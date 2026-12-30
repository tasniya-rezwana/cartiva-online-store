require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(require("os").tmpdir(), "cartiva-data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "cartiva.db"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Other',
 price INTEGER NOT NULL DEFAULT 0, stock INTEGER NOT NULL DEFAULT 0,
 image TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL,
 phone TEXT NOT NULL, address TEXT NOT NULL, items_json TEXT NOT NULL,
 total INTEGER NOT NULL, payment_method TEXT NOT NULL DEFAULT 'COD',
 status TEXT NOT NULL DEFAULT 'New', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);
if (db.prepare("SELECT COUNT(*) n FROM products").get().n === 0) {
  const insert = db.prepare("INSERT INTO products (name,category,price,stock,image,description) VALUES (?,?,?,?,?,?)");
  [
    ["Everyday Backpack","Fashion",1250,12,"https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800","Daily-use backpack"],
    ["Wireless Headphones","Electronics",1890,8,"https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800","Comfortable wireless headphones"],
    ["Classic Wrist Watch","Accessories",2350,6,"https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800","Elegant everyday watch"]
  ].forEach(p => insert.run(...p));
}

const required = ["ADMIN_USERNAME","ADMIN_PASSWORD","SESSION_SECRET","WHATSAPP_NUMBER"];
for (const key of required) {
  if (!process.env[key]) console.warn(`WARNING: ${key} is not configured.`);
}
if ((process.env.SESSION_SECRET || "").length < 32) {
  console.warn("WARNING: SESSION_SECRET should be at least 32 characters.");
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.set("trust proxy", 1);
app.use(session({
  store: new SQLiteStore({ db: "sessions.db", dir: DATA_DIR }),
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret-now",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 1000*60*60*8 }
}));
const publicDir = path.join(__dirname, "public");
app.use(express.static(publicDir));

function adminOnly(req,res,next){ if(req.session && req.session.admin) return next(); return res.status(401).json({error:"Please log in"}); }
function cleanText(v,max=500){ return String(v ?? "").trim().slice(0,max); }
function validProduct(p){
  const name=cleanText(p.name,120), category=cleanText(p.category,60)||"Other";
  const price=Number(p.price), stock=Number(p.stock);
  if(!name || !Number.isInteger(price) || price<0 || !Number.isInteger(stock) || stock<0) return null;
  return {name,category,price,stock,image:cleanText(p.image,1000),description:cleanText(p.description,1000)};
}
app.get("/api/config",(req,res)=>res.json({storeName:process.env.STORE_NAME||"CARTIVA",whatsapp:process.env.WHATSAPP_NUMBER||""}));
app.get("/api/products",(req,res)=>res.json(db.prepare("SELECT id,name,category,price,stock,image,description FROM products ORDER BY id DESC").all()));
app.post("/api/orders",(req,res)=>{
  const name=cleanText(req.body.name,100), phone=cleanText(req.body.phone,30), address=cleanText(req.body.address,500);
  const method=cleanText(req.body.paymentMethod,30)||"Cash on Delivery";
  const items=Array.isArray(req.body.items)?req.body.items:[];
  if(!name||!phone||!address||!items.length) return res.status(400).json({error:"Please complete all order details."});
  if(items.length>50) return res.status(400).json({error:"Too many items."});
  let total=0, finalItems=[];
  const tx=db.transaction(()=>{
    for(const item of items){
      const id=Number(item.id), qty=Number(item.qty);
      if(!Number.isInteger(id)||!Number.isInteger(qty)||qty<1||qty>99) throw new Error("Invalid item.");
      const product=db.prepare("SELECT id,name,price,stock FROM products WHERE id=?").get(id);
      if(!product || product.stock<qty) throw new Error(`Not enough stock for ${product?.name||"a product"}.`);
      total += product.price*qty;
      finalItems.push({id:product.id,name:product.name,price:product.price,qty});
      db.prepare("UPDATE products SET stock=stock-? WHERE id=?").run(qty,id);
    }
    const info=db.prepare("INSERT INTO orders (customer_name,phone,address,items_json,total,payment_method) VALUES (?,?,?,?,?,?)")
      .run(name,phone,address,JSON.stringify(finalItems),total,method);
    return Number(info.lastInsertRowid);
  });
  try {
    const orderId=tx();
    res.status(201).json({orderId,total,items:finalItems,storeName:process.env.STORE_NAME||"CARTIVA",whatsapp:process.env.WHATSAPP_NUMBER||""});
  } catch(e){ res.status(400).json({error:e.message}); }
});
app.post("/api/admin/login",async(req,res)=>{
  const username=cleanText(req.body.username,100), password=String(req.body.password||"");
  const expectedUser=process.env.ADMIN_USERNAME||"";
  const expectedPass=process.env.ADMIN_PASSWORD||"";
  if(!expectedUser||!expectedPass||username!==expectedUser || !(await bcrypt.compare(password, await bcrypt.hash(expectedPass, 10)))) {
    return res.status(401).json({error:"Username or password is incorrect."});
  }
  req.session.admin=true;
  res.json({ok:true});
});
app.post("/api/admin/logout",(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get("/api/admin/me",(req,res)=>res.json({admin:!!req.session.admin}));
app.get("/api/admin/orders",adminOnly,(req,res)=>{
  const rows=db.prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 300").all();
  res.json(rows.map(o=>({...o,items:JSON.parse(o.items_json)})));
});
app.patch("/api/admin/orders/:id",adminOnly,(req,res)=>{
  const status=cleanText(req.body.status,30);
  if(!["New","Confirmed","Shipped","Delivered","Cancelled"].includes(status)) return res.status(400).json({error:"Invalid status."});
  const result=db.prepare("UPDATE orders SET status=? WHERE id=?").run(status,Number(req.params.id));
  res.json({ok:result.changes>0});
});
app.post("/api/admin/products",adminOnly,(req,res)=>{
  const p=validProduct(req.body); if(!p) return res.status(400).json({error:"Check product name, price and stock."});
  const r=db.prepare("INSERT INTO products(name,category,price,stock,image,description) VALUES(@name,@category,@price,@stock,@image,@description)").run(p);
  res.status(201).json({id:r.lastInsertRowid});
});
app.put("/api/admin/products/:id",adminOnly,(req,res)=>{
  const p=validProduct(req.body); if(!p) return res.status(400).json({error:"Check product name, price and stock."});
  db.prepare("UPDATE products SET name=@name,category=@category,price=@price,stock=@stock,image=@image,description=@description WHERE id=@id").run({...p,id:Number(req.params.id)});
  res.json({ok:true});
});
app.delete("/api/admin/products/:id",adminOnly,(req,res)=>{
  db.prepare("DELETE FROM products WHERE id=?").run(Number(req.params.id)); res.json({ok:true});
});
app.get("*",(req,res)=>res.sendFile(path.join(publicDir,"index.html")));
app.listen(PORT,()=>console.log(`CARTIVA running on port ${PORT}`));

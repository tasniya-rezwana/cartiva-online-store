CARTIVA ওয়েবসাইট — সহজ সেটআপ

এই প্রজেক্টে আছে:
১) সব পণ্যের অনলাইন ক্যাটালগ, সার্চ ও ক্যাটাগরি
২) Shopping Cart ও Checkout
৩) অর্ডার WhatsApp-এ পাঠানোর ব্যবস্থা
৪) Admin Login
৫) পণ্য Add / Edit / Delete
৬) অর্ডার দেখা ও স্ট্যাটাস পরিবর্তন

কম্পিউটারে চালাতে:
১. Node.js 20 বা নতুন ভার্সন ইনস্টল করুন।
২. ZIP Extract করুন।
৩. CARTIVA_store ফোল্ডারে Terminal / Command Prompt খুলুন।
৪. npm install লিখে Enter দিন।
৫. .env.example ফাইল কপি করে .env নাম দিন।
৬. .env ফাইলে ADMIN_USERNAME, ADMIN_PASSWORD এবং SESSION_SECRET নিজের মতো শক্তিশালী মান দিন।
৭. npm start লিখে Enter দিন।
৮. Browser-এ http://localhost:3000 খুলুন।
৯. Admin বাটনে গিয়ে নিজের username/password দিয়ে লগইন করুন।

সতর্কতা:
- .env ফাইল কখনো GitHub-এ Upload করবেন না।
- Admin password কাউকে দেবেন না।
- ফ্রি Hosting-এ Database মুছে যেতে পারে। স্থায়ী Database/Backup নিশ্চিত না করে আসল অর্ডার নেবেন না।
- WhatsApp-এ অর্ডারের লেখা খুলবে; ক্রেতাকে WhatsApp-এ Send চাপতে হবে।
- Online payment এখনো যুক্ত হয়নি। SSLCommerz/bKash/Nagad merchant gateway যুক্ত ও যাচাই করতে হবে।

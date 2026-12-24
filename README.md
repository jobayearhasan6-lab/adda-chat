# Adda: অপরিচিতের সাথে চ্যাট

## ১. GitHub
1. github.com-এ New repository চাপুন, নাম দিন `adda-chat`।
2. "uploading an existing file" চাপুন।
3. `index.js`, `page.html`, `wrangler.jsonc`, `README.md` আপলোড করে Commit করুন।
   ফাইলের নাম হুবহু এমনই থাকতে হবে, কোনো ফোল্ডারে রাখবেন না।

## ২. Cloudflare
1. dash.cloudflare.com → Workers & Pages → Create → GitHub repository ইমপোর্ট।
2. `adda-chat` রিপোজিটরি বেছে নিন।
3. Deploy command: `npx wrangler deploy` (Build command ফাঁকা)।
4. Deploy চাপুন। লিঙ্ক হবে `adda-chat.আপনার-নাম.workers.dev`।

Worker-এর নাম আর wrangler.jsonc-এর `name` একই রাখতে হবে।

## টেস্ট
দুইটা আলাদা ব্রাউজারে (যেমন Chrome ও Firefox) লিঙ্ক খুলে Start চাপুন।

## জানা সীমা
- ৩ জন আলাদা ইউজার রিপোর্ট করলে ওই IP ২৪ ঘণ্টা ব্যান হয়। মোবাইল নেটওয়ার্কে একই IP অনেকে ব্যবহার করতে পারে।
- শব্দ ফিল্টার প্রাথমিক; `index.js`-এর `BAD` লাইনে শব্দ যোগ করুন।
- ১৮+ চেকবক্স বয়স যাচাই করে না।

# Firebase features setup

The storefront and admin notification center use Firestore in the `yaxshi-niyat-shop` Firebase project. The server-side validation, seven-day moderation blocks, event notifications, and Telegram delivery run in Firebase Cloud Functions.

## Deploy Firestore rules and Functions

1. Enable Cloud Firestore and Firebase Authentication in the Firebase console. Enable the Google provider under **Authentication → Sign-in method** to keep Google login available.
2. Install the Firebase CLI, sign in, and select the `yaxshi-niyat-shop` project.
3. Configure the Telegram secrets without adding them to browser code:

   ```powershell
   firebase functions:secrets:set TELEGRAM_BOT_TOKEN
   firebase functions:secrets:set TELEGRAM_GROUP_ID
   ```

4. Deploy the rules and Functions:

   ```powershell
   firebase deploy --only firestore:rules,functions
   ```

5. In the admin panel, open **Tizim boshqaruvi → Xabarnomalar** to review notification preferences. Telegram delivery is enabled by default and can be turned off there.

Cloud Functions deployment may require the Firebase project to use the Blaze billing plan. Do not put Telegram credentials in HTML, JavaScript, or the public Firebase configuration.

## Phone and password accounts

- Google sign-in remains available. Customers can also register with a +998 phone number, name, address, and password, then sign in with phone and password.
- Phone/password accounts use Firebase custom tokens. Passwords are salted and hashed in the server-only `phoneCredentials` collection; the browser cannot read or write those records. Profile details are stored in `users`.
- Successful registration saves the account and returns the customer to the login form; signing in happens separately with that phone number and password.
- This flow does not send an SMS, so it does not verify ownership of the entered phone number. A person could register an unclaimed number that belongs to someone else.
- Phone/password accounts use a separate credential record from Google accounts. Customers who want both methods on one account should continue using the same Google sign-in; account linking is not included.
- Deploy the Functions and Firestore rules after enabling Google sign-in in Firebase Authentication. Do not store account passwords in `db.json`.

## What creates notifications

- A Firebase Authentication account creation creates a user record and notification.
- A cart checkout creates a new order request; the displayed total is an estimate and is not a payment.
- A signed-in customer can submit one rating/review per product.
- A homepage message is stored for the admin. Profanity triggers a seven-day block for that account or email identity; repeated submissions are also rate-limited.
- An inventory notification is created only when a Firestore `products/{id}.stock` value changes from a positive number to `0`. Low-stock thresholds are intentionally not used. No stock values are invented or initialized by the app.

The admin notification center reads the latest 100 events and lets the admin mark individual or all unread notifications as read. Firestore rules restrict customer records, messages, orders, notification settings, and notification state to the configured admin email.

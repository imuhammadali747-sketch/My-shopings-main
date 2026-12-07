# Firebase features setup

The storefront and admin notification center use Firestore in the `yaxshi-niyat-shop` Firebase project. Firebase Cloud Functions handle server-side validation, moderation, and event notifications. Homepage contact messages use the `/contact` server/Netlify endpoint instead.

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

## Google and SMS phone sign-in

- Enable both **Google** and **Phone** providers under **Authentication → Sign-in method**.
- Add `localhost` (for Google login) and the deployed Netlify domain under **Authentication → Settings → Authorized domains**. Enable Uzbekistan in the Phone provider's **SMS region policy**. Real phone SMS requires the deployed domain; Firebase does not allow `localhost` for phone-auth SMS. Use Firebase fictional test numbers for local testing.
- Google sign-in remains available. Phone registration and login both verify ownership of the +998 phone number by SMS; an already registered number must use **Kirish** instead of registering again.
- Authentication uses Firebase on both local and deployed pages. User accounts are created in Firebase Authentication after SMS verification or Google sign-in.
- Product cards include a 3D action, add-to-cart, share, and account-based like toggle. The cement M-400 3D action opens its existing viewer; other products report when a model is unavailable. Like status and counts use the `getProductLikeSummary` and `toggleProductLike` callable functions, so deploy Cloud Functions after pulling this change. A Firebase account can like each product once and can remove its like.
- Products currently remain in the page markup, while checkout orders use the existing Firebase callable function. `db.json` is not used by the app. Moving products into Firestore is a separate follow-up; once the storefront reads products from Firestore, adding a product there will not require a Netlify redeploy.

## What creates notifications

- A Firebase Authentication account creation creates a user record and notification.
- A cart checkout creates a new order request; the displayed total is an estimate and is not a payment.
- Product-card ratings and comments are not offered in the storefront.
- Contact-form messages use the `/contact` backend and are sent only to Telegram chat `7760266014`, not to a group. Set `TELEGRAM_BOT_TOKEN` in local `.env` or Netlify environment variables; the Telegram account must start a chat with the bot before direct messages can be delivered. Other Firebase admin notifications use the configured `TELEGRAM_GROUP_ID`.
- An inventory notification is created only when a Firestore `products/{id}.stock` value changes from a positive number to `0`. Low-stock thresholds are intentionally not used. No stock values are invented or initialized by the app.

The admin notification center reads the latest 100 events and lets the admin mark individual or all unread notifications as read. Firestore rules restrict customer records, messages, orders, notification settings, and notification state to the configured admin email.

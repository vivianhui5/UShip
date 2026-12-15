# UShip (BoxRides customer app)

A React Native app for requesting package pickups and deliveries. Drivers use the companion app, [uship-driver](https://github.com/vivianhui5/uship-driver).

- Request a pickup with addresses picked through Google Places
- Pay by card with Stripe
- Track your packages and their delivery status
- Message your driver in the app
- Email sign-up and profiles

## Stack

- React Native with Expo
- Firebase Auth, Firestore and Cloud Functions
- Stripe, Google Maps and Places

## Run locally

- `cd uship && npm install`
- Put your Firebase web config in `uship/config/firebase.js` and your Stripe publishable key in `uship/App.js`
- Set the Cloud Functions secrets (Stripe secret key, Google Maps key) with `firebase functions:config:set`
- `npx expo start`

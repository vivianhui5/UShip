# UShip (BoxRides customer app)

A React Native app for requesting package pickups and deliveries. Drivers use the companion app, [uship-driver](https://github.com/vivianhui5/uship-driver).

- Request a pickup with addresses picked through Google Places
- Pay by card with Stripe
- Track your packages and their delivery status
- Message your driver in the app
- Email sign-up and profiles

## Stack

- React Native with Expo
- Firebase Auth, Firestore, Storage and Cloud Functions
- Stripe, Shippo, Google Maps and Places

## Run locally

- `cd uship && npm install`
- Add your Firebase, Stripe and Google keys to `uship/.env` and `uship/functions/.env`
- `npx expo start`

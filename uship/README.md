# BoxRides - Delivery Coordination App

A React Native Expo app for coordinating package pickups and deliveries with Firebase backend.

## Features

- **Authentication**: Email/password login and registration
- **Package Management**: Create and track packages
- **Delivery Tracking**: Monitor delivery status and location
- **Real-time Messaging**: Communication between users
- **User Profiles**: Manage account settings

## Tech Stack

- React Native with Expo
- Firebase (Authentication, Firestore, Storage)
- React Navigation
- Expo Vector Icons

## Setup Instructions

### 1. Firebase Configuration

1. Create a new Firebase project at https://console.firebase.google.com/
2. Enable Authentication with Email/Password provider
3. Create a Firestore database
4. Enable Firebase Storage
5. Get your Firebase config from Project Settings > General

### 2. Update Firebase Config

Replace the placeholder values in `config/firebase.js` with your actual Firebase configuration:

```javascript
const firebaseConfig = {
  apiKey: "your-actual-api-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-actual-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "your-messaging-sender-id",
  appId: "your-actual-app-id"
};
```

### 3. Firestore Security Rules

Set up the following security rules in Firestore:

```javascript
_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can read/write their own data
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Packages
    match /packages/{packageId} {
      allow read, write: if request.auth != null;
    }
    
    // Deliveries
    match /deliveries/{deliveryId} {
      allow read, write: if request.auth != null;
    }
    
    // Messages
    match /messages/{messageId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

### 4. Run the App

```bash
npm install
npm start
```

## Project Structure

```
uship/
├── config/
│   └── firebase.js          # Firebase configuration
├── context/
│   └── AuthContext.js       # Authentication context
├── screens/
│   ├── LoginScreen.js       # Login/signup screen
│   ├── PackageScreen.js     # Package management
│   ├── DeliveryScreen.js    # Delivery tracking
│   ├── MessagingScreen.js   # Messages/chat
│   └── ProfileScreen.js     # User profile
├── services/
│   └── firebase.js          # Firebase service functions
└── App.js                   # Main app with navigation
```

## Database Collections

### packages
```javascript
{
  id: string,
  userId: string,
  title: string,
  description: string,
  pickupAddress: string,
  deliveryAddress: string,
  status: 'pending' | 'assigned' | 'picked_up' | 'delivered',
  createdAt: timestamp,
  updatedAt: timestamp
}
```

### deliveries
```javascript
{
  id: string,
  packageId: string,
  driverId: string,
  status: 'assigned' | 'en_route_pickup' | 'picked_up' | 'en_route_delivery' | 'delivered',
  currentLocation: { latitude: number, longitude: number },
  createdAt: timestamp,
  updatedAt: timestamp
}
```

### messages
```javascript
{
  id: string,
  participants: [userId1, userId2],
  senderId: string,
  text: string,
  timestamp: timestamp,
  read: boolean
}
```

### users
```javascript
{
  id: string,
  email: string,
  name: string,
  phone: string,
  role: 'customer' | 'driver',
  createdAt: timestamp,
  updatedAt: timestamp
}
```

## Next Steps

1. Set up your Firebase project and update the configuration
2. Implement detailed package creation forms
3. Add map integration for delivery tracking
4. Build out the messaging system
5. Add payment integration
6. Implement push notifications

## Support

For issues and questions, please create an issue in the repository. rules
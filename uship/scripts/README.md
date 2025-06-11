# UShip Test Data Population Scripts

This directory contains scripts to populate your Firebase database with test data for development and testing purposes.

## Setup

1. Navigate to the scripts directory:
   ```bash
   cd uship/scripts
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Usage

### Populate Test Data
To create test users and orders:
```bash
npm run populate
# or
node populateTestData.js
```

This will create:
- **15 random test users** with realistic names, emails, phone numbers, and addresses
- **15-45 random orders** (each user creates 1-3 orders)
- **Automatic order acceptance** (~30% of orders get randomly accepted)
- **Conversations and messages** between users who have orders together

### Clean Up Test Data
To remove all test data:
```bash
npm run cleanup
# or
node populateTestData.js cleanup
```

This will delete all users and orders marked with `isTestUser: true` and `isTestOrder: true` flags.

## What Gets Created

### Test Users
- Realistic first and last names
- Email addresses based on names
- Phone numbers in (XXX) XXX-XXXX format
- Random US addresses
- Flagged with `isTestUser: true` for easy cleanup

### Test Orders
- Random pickup and delivery addresses
- Realistic package descriptions (electronics, clothing, documents, etc.)
- Random dimensions and weights
- Bid prices between $15-$150
- Future deadlines (1-10 days from now)
- Optional notes (70% of orders)
- Flagged with `isTestOrder: true` for easy cleanup

### Conversations & Messages
- Created automatically when orders are accepted
- Initial driver message to customer
- Sometimes includes customer responses
- Realistic conversation flow

## Testing Scenarios

After running the script, you can test:

1. **Messaging System**: Check the Messages tab to see conversations
2. **Order Management**: View orders in Profile tab
3. **Delivery Marketplace**: See available orders in Delivery tab
4. **Pickup Scheduling**: Use the time picker in conversations
5. **Order Acceptance Flow**: Accept new orders and see conversations created

## Safety Features

- All test data is clearly flagged for identification
- Cleanup script only removes flagged test data
- Your existing real data will not be affected
- Firebase config is already included (matches your app)

## Troubleshooting

If you get Firebase permission errors:
1. Make sure your Firebase rules allow read/write access
2. Check that the Firebase config in the script matches your project
3. Verify your Firebase project is set up correctly

If the script fails to run:
1. Make sure you're in the `uship/scripts` directory
2. Run `npm install` to install dependencies
3. Check that Node.js is installed on your system

## Firebase Collections Used

The script creates/modifies these Firebase collections:
- `users` - Test user accounts
- `orders` - Delivery orders
- `conversations` - Chat conversations between users
- `messages` - Individual chat messages

All test data can be viewed in your Firebase Console under Firestore Database. 
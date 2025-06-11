const { initializeApp } = require('firebase/app');
const { getFirestore, collection, addDoc, doc, setDoc } = require('firebase/firestore');

// Firebase config - using the same config as the main app
const firebaseConfig = {
  apiKey: "AIzaSyDZOSWQ-hiIccwcqywwBoBXw7NOEr5CPHo",
  authDomain: "uship-4a210.firebaseapp.com",
  projectId: "uship-4a210",
  storageBucket: "uship-4a210.appspot.com",
  messagingSenderId: "820223089947",
  appId: "1:820223089947:web:5539f68c73d2d3b43007be",
  measurementId: "G-FSBSRP71T5"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Sample data arrays
const firstNames = ['John', 'Jane', 'Mike', 'Sarah', 'David', 'Emily', 'Chris', 'Lisa', 'Mark', 'Anna', 'Tom', 'Rachel', 'Steve', 'Maria', 'Alex'];
const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson'];

const streets = ['Main St', 'Oak Ave', 'Pine Rd', 'Elm Dr', 'Maple Ln', 'Cedar Blvd', 'First St', 'Second Ave', 'Third St', 'Park Ave', 'Broadway', 'Washington St', 'Lincoln Ave', 'Madison Dr'];
const cities = ['San Francisco', 'Los Angeles', 'New York', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia', 'San Antonio', 'San Diego', 'Dallas', 'Austin', 'Jacksonville', 'Fort Worth', 'Columbus', 'Charlotte'];
const states = ['CA', 'NY', 'TX', 'FL', 'IL', 'PA', 'OH', 'GA', 'NC', 'MI', 'NJ', 'VA', 'WA', 'AZ', 'MA'];

const packageDescriptions = [
  'Small electronics box',
  'Clothing package',
  'Documents envelope',
  'Art supplies box',
  'Kitchen appliances',
  'Books and magazines',
  'Computer equipment',
  'Home decor items',
  'Sports equipment',
  'Musical instruments',
  'Toy collection',
  'Office supplies',
  'Craft materials',
  'Food delivery',
  'Medical supplies'
];

const notes = [
  'Handle with care - fragile items inside',
  'No rush, flexible timing',
  'Please call when arriving',
  'Leave at front door if not home',
  'Heavy package, might need help',
  'Time sensitive delivery',
  'Keep upright during transport',
  'Temperature sensitive items',
  'Signature required upon delivery',
  'High value items - please be careful'
];

// Helper functions
function getRandomElement(array) {
  return array[Math.floor(Math.random() * array.length)];
}

function getRandomNumber(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getRandomFloat(min, max, decimals = 2) {
  return parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
}

function generateAddress() {
  const streetNumber = getRandomNumber(100, 9999);
  const street = getRandomElement(streets);
  const city = getRandomElement(cities);
  const state = getRandomElement(states);
  const zip = getRandomNumber(10000, 99999);
  return `${streetNumber} ${street}, ${city}, ${state} ${zip}`;
}

function generatePhoneNumber() {
  const area = getRandomNumber(200, 999);
  const exchange = getRandomNumber(200, 999);
  const number = getRandomNumber(1000, 9999);
  return `(${area}) ${exchange}-${number}`;
}

function generateEmail(firstName, lastName) {
  const domains = ['gmail.com', 'yahoo.com', 'outlook.com', 'email.com', 'test.com'];
  const domain = getRandomElement(domains);
  return `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${domain}`;
}

function generateFutureDate(minDays = 1, maxDays = 14) {
  const now = new Date();
  const futureDate = new Date(now.getTime() + (getRandomNumber(minDays, maxDays) * 24 * 60 * 60 * 1000));
  // Add random hours (6 AM to 10 PM)
  futureDate.setHours(getRandomNumber(6, 22), getRandomNumber(0, 59), 0, 0);
  return futureDate;
}

async function createTestUser(firstName, lastName) {
  const userData = {
    username: `${firstName}${lastName}`,
    email: generateEmail(firstName, lastName),
    phoneNumber: generatePhoneNumber(),
    address: generateAddress(),
    password: 'password', // Standard password for all test users
    role: 'Customer',
    createdAt: new Date(),
    isTestUser: true // Flag to identify test users
  };

  console.log(`Creating user: ${userData.username}`);
  const userRef = await addDoc(collection(db, 'users'), userData);
  
  return {
    id: userRef.id,
    ...userData
  };
}

async function createTestOrder(user) {
  const deadlineDate = generateFutureDate(1, 10);
  
  const orderData = {
    userId: user.id,
    userName: user.username,
    userEmail: user.email,
    userPhone: user.phoneNumber,
    pickupAddress: generateAddress(),
    destinationAddress: generateAddress(),
    packageDescription: getRandomElement(packageDescriptions),
    length: parseFloat(getRandomNumber(6, 36).toString()),
    width: parseFloat(getRandomNumber(6, 24).toString()),
    height: parseFloat(getRandomNumber(4, 18).toString()),
    weight: parseFloat(getRandomNumber(1, 50).toString()),
    bidPrice: parseFloat(getRandomFloat(15, 150).toString()),
    deadline: deadlineDate.toISOString(), // Store as ISO string like PackageScreen does
    notes: Math.random() > 0.3 ? getRandomElement(notes) : '', // 70% chance of having notes
    status: 'pending',
    accepted: '', // Empty string - will be filled when someone accepts the order
    acceptedBy: null, // Will store the driver info when accepted
    acceptedAt: null, // Will store acceptance timestamp
    createdAt: new Date(),
    updatedAt: new Date(),
    isTestOrder: true // Flag to identify test orders
  };

  console.log(`Creating order for ${user.username}: $${orderData.bidPrice} delivery`);
  const orderRef = await addDoc(collection(db, 'orders'), orderData);
  
  return {
    id: orderRef.id,
    ...orderData
  };
}

async function acceptRandomOrders(users, orders) {
  console.log('\nAccepting some random orders to create conversations...');
  
  // Accept about 20% of orders randomly (reduced from 30% to leave more available)
  const ordersToAccept = orders.filter(() => Math.random() < 0.2);
  
  console.log(`Will accept ${ordersToAccept.length} out of ${orders.length} orders`);
  
  for (const order of ordersToAccept) {
    // Find a random driver (different from order creator)
    const availableDrivers = users.filter(user => user.id !== order.userId);
    if (availableDrivers.length === 0) continue;
    
    const driver = getRandomElement(availableDrivers);
    
    // Accept the order
    const { doc, updateDoc } = require('firebase/firestore');
    const orderRef = doc(db, 'orders', order.id);
    
    const driverInfo = {
      driverId: driver.id,
      driverName: driver.username,
      driverEmail: driver.email,
      driverPhone: driver.phoneNumber
    };
    
    await updateDoc(orderRef, {
      accepted: 'yes',
      acceptedBy: driverInfo,
      acceptedAt: new Date(),
      status: 'accepted',
      updatedAt: new Date()
    });
    
    console.log(`${driver.username} accepted order from ${order.userName}`);
    
    // Create conversation (import from MessagingScreen)
    try {
      // Since we can't easily import the function, we'll create the conversation manually
      const conversationData = {
        orderId: order.id,
        participant1Id: order.userId,
        participant1Name: order.userName,
        participant1Email: order.userEmail,
        participant2Id: driver.id,
        participant2Name: driver.username,
        participant2Email: driver.email,
        lastMessage: `Hi! I've accepted your delivery order and will handle the pickup from ${order.pickupAddress} to ${order.destinationAddress}. Let me know when you're ready!`,
        lastMessageAt: new Date(),
        lastMessageBy: driver.id,
        createdAt: new Date(),
      };
      
      const conversationRef = await addDoc(collection(db, 'conversations'), conversationData);
      
      // Add initial message
      const messageData = {
        conversationId: conversationRef.id,
        senderId: driver.id,
        senderName: driver.username,
        message: `Hi! I've accepted your delivery order and will handle the pickup from ${order.pickupAddress} to ${order.destinationAddress}. Let me know when you're ready!`,
        createdAt: new Date(),
      };
      
      await addDoc(collection(db, 'messages'), messageData);
      
      console.log(`Created conversation between ${order.userName} and ${driver.username}`);
      
      // Maybe add a few more messages
      if (Math.random() > 0.5) {
        const responses = [
          'Great! What time works best for pickup?',
          'Perfect timing! I can be ready anytime after 2 PM.',
          'Thanks for accepting! The package is ready to go.',
          'Awesome! Let me know when you\'re on your way.',
          'Sounds good! How long will delivery take?'
        ];
        
        // Customer response
        const customerMessage = {
          conversationId: conversationRef.id,
          senderId: order.userId,
          senderName: order.userName,
          message: getRandomElement(responses),
          createdAt: new Date(Date.now() + 300000), // 5 minutes later
        };
        
        await addDoc(collection(db, 'messages'), customerMessage);
        
        // Update conversation last message
        await updateDoc(doc(db, 'conversations', conversationRef.id), {
          lastMessage: customerMessage.message,
          lastMessageAt: customerMessage.createdAt,
          lastMessageBy: order.userId,
        });
      }
      
    } catch (error) {
      console.error('Error creating conversation:', error);
    }
  }
}

async function populateTestData() {
  console.log('🚀 Starting test data population...\n');
  
  try {
    // Create test users
    console.log('Creating test users...');
    const users = [];
    for (let i = 0; i < 15; i++) {
      const firstName = getRandomElement(firstNames);
      const lastName = getRandomElement(lastNames);
      const user = await createTestUser(firstName, lastName);
      users.push(user);
    }
    
    console.log(`✅ Created ${users.length} test users\n`);
    
    // Create test orders
    console.log('Creating test orders...');
    const orders = [];
    for (const user of users) {
      // Each user creates 1-3 orders
      const numOrders = getRandomNumber(1, 3);
      for (let i = 0; i < numOrders; i++) {
        const order = await createTestOrder(user);
        orders.push(order);
      }
    }
    
    console.log(`✅ Created ${orders.length} test orders\n`);
    
    // Accept some orders randomly to create conversations
    await acceptRandomOrders(users, orders);
    
    console.log('\n🎉 Test data population completed!');
    console.log(`📊 Summary:`);
    console.log(`   - Users created: ${users.length}`);
    console.log(`   - Orders created: ${orders.length}`);
    console.log(`   - Check your Firebase console to see the data`);
    console.log(`   - All test data is flagged with isTestUser/isTestOrder fields`);
    
  } catch (error) {
    console.error('❌ Error populating test data:', error);
  }
}

// Add cleanup function
async function cleanupTestData() {
  console.log('🧹 Cleaning up test data...\n');
  
  try {
    const { collection, query, where, getDocs, deleteDoc, doc } = require('firebase/firestore');
    
    // Clean up test users
    const usersQuery = query(collection(db, 'users'), where('isTestUser', '==', true));
    const usersSnapshot = await getDocs(usersQuery);
    let deletedUsers = 0;
    
    for (const userDoc of usersSnapshot.docs) {
      await deleteDoc(doc(db, 'users', userDoc.id));
      deletedUsers++;
    }
    
    // Clean up test orders
    const ordersQuery = query(collection(db, 'orders'), where('isTestOrder', '==', true));
    const ordersSnapshot = await getDocs(ordersQuery);
    let deletedOrders = 0;
    
    for (const orderDoc of ordersSnapshot.docs) {
      await deleteDoc(doc(db, 'orders', orderDoc.id));
      deletedOrders++;
    }
    
    // Clean up conversations and messages (they don't have test flags, so we'll need to be more careful)
    // For now, just log that manual cleanup might be needed
    
    console.log(`✅ Cleanup completed!`);
    console.log(`   - Deleted ${deletedUsers} test users`);
    console.log(`   - Deleted ${deletedOrders} test orders`);
    console.log(`   - Note: You may need to manually clean up conversations and messages created during testing`);
    
  } catch (error) {
    console.error('❌ Error during cleanup:', error);
  }
}

// Check command line arguments
const args = process.argv.slice(2);
const command = args[0];

if (command === 'cleanup') {
  cleanupTestData();
} else if (command === 'populate' || !command) {
  populateTestData();
} else {
  console.log('Usage:');
  console.log('  node populateTestData.js          - Populate test data');
  console.log('  node populateTestData.js populate - Populate test data');
  console.log('  node populateTestData.js cleanup  - Clean up test data');
} 
import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, ActivityIndicator } from 'react-native';
import { StripeProvider } from '@stripe/stripe-react-native';

// Import screens
import RequestScreen from './screens/RequestScreen';
import MessagingScreen from './screens/MessagingScreen';
import ProfileScreen from './screens/ProfileScreen';
import LoginScreen from './screens/LoginScreen';
import ProfileCreationScreen from './screens/ProfileCreationScreen';
import MyPackagesScreen from './screens/MyPackagesScreen';

// Import messaging service to get unread count
import { getUserConversations } from './services/messagingService';
import { login } from './services/firebase';

const Tab = createBottomTabNavigator();

export default function App() {
  const [currentCustomer, setCurrentCustomer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [showProfileCreation, setShowProfileCreation] = useState(false);

  useEffect(() => {
    loadStoredCustomer();
  }, []);

  useEffect(() => {
    if (currentCustomer) {
      loadUnreadCount();
      // Set up interval to periodically check for new messages
      const interval = setInterval(loadUnreadCount, 30000); // Check every 30 seconds
      return () => clearInterval(interval);
    }
  }, [currentCustomer]);

  const loadStoredCustomer = async () => {
    try {
      const storedCustomer = await AsyncStorage.getItem('currentCustomer');
      if (storedCustomer) {
        setCurrentCustomer(JSON.parse(storedCustomer));
      }
    } catch (error) {
      console.error('Error loading stored customer:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUnreadCount = async () => {
    if (!currentCustomer) return;
    
    try {
      const conversations = await getUserConversations(currentCustomer.id);
      const unreadCount = conversations.reduce((total, conv) => {
        return total + (conv.unreadCount || 0);
      }, 0);
      setTotalUnreadCount(unreadCount);
    } catch (error) {
      console.error('Error loading unread count:', error);
    }
  };

  const MessagesTabIcon = ({ focused, color, size }) => {
    const iconName = focused ? 'chatbubbles' : 'chatbubbles-outline';
    
    return (
      <View style={{ position: 'relative' }}>
        <Ionicons name={iconName} size={size} color={color} />
        {totalUnreadCount > 0 && (
          <View style={{
            position: 'absolute',
            right: -6,
            top: -3,
            backgroundColor: '#dc3545',
            borderRadius: 10,
            minWidth: 20,
            height: 20,
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 4,
          }}>
            <Text style={{
              color: '#fff',
              fontSize: 12,
              fontWeight: 'bold',
            }}>
              {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
            </Text>
          </View>
        )}
      </View>
    );
  };

  const handleLogin = async (customer) => {
    console.log('App: handleLogin called with customer:', customer);
    try {
      console.log('App: Saving customer to AsyncStorage...');
      await AsyncStorage.setItem('currentCustomer', JSON.stringify(customer));
      console.log('App: Customer saved successfully');
      setCurrentCustomer(customer);
      setShowProfileCreation(false);
    } catch (error) {
      console.error('App: Error saving login:', {
        error,
        message: error.message,
        stack: error.stack
      });
    }
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('currentCustomer');
      setCurrentCustomer(null);
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const updateCustomer = async (updatedCustomer) => {
    try {
      await AsyncStorage.setItem('currentCustomer', JSON.stringify(updatedCustomer));
      setCurrentCustomer(updatedCustomer);
    } catch (error) {
      console.error('Error updating customer:', error);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!currentCustomer) {
    console.log('App: Rendering auth screens, showProfileCreation:', showProfileCreation);
    console.log('App: onLogin function:', handleLogin);
    return (
      <StripeProvider
        publishableKey="pk_test_51RYzKlQSsXeshODw7k95HZ9anpc9YpldTnbhjndz0nihRDB6GPj9EDeVYuyL5MQ7p0WyNQDUVSpMX4iuSV7Uzxla00vJ5OVib0"
        urlScheme="uship" // required for 3D Secure and returning to your app
      >
        <NavigationContainer>
          {showProfileCreation ? (
            <ProfileCreationScreen 
              onLogin={(customer) => {
                console.log('App: ProfileCreationScreen onLogin callback called with:', customer);
                handleLogin(customer);
              }} 
            />
          ) : (
            <LoginScreen 
              onLogin={handleLogin} 
              onSignUp={() => {
                console.log('App: Switching to profile creation screen');
                setShowProfileCreation(true);
              }} 
            />
          )}
        </NavigationContainer>
      </StripeProvider>
    );
  }

  return (
    <StripeProvider
      publishableKey="pk_test_51RYzKlQSsXeshODw7k95HZ9anpc9YpldTnbhjndz0nihRDB6GPj9EDeVYuyL5MQ7p0WyNQDUVSpMX4iuSV7Uzxla00vJ5OVib0"
      urlScheme="uship" // required for 3D Secure and returning to your app
    >
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            tabBarIcon: ({ focused, color, size }) => {
              let iconName;

              if (route.name === 'Request') {
                iconName = focused ? 'add-circle' : 'add-circle-outline';
                return <Ionicons name={iconName} size={size} color={color} />;
              } else if (route.name === 'My Packages') {
                iconName = focused ? 'cube' : 'cube-outline';
                return <Ionicons name={iconName} size={size} color={color} />;
              } else if (route.name === 'Messages') {
                return <MessagesTabIcon focused={focused} color={color} size={size} />;
              } else if (route.name === 'Profile') {
                iconName = focused ? 'person' : 'person-outline';
                return <Ionicons name={iconName} size={size} color={color} />;
              }
            },
            tabBarActiveTintColor: '#007AFF',
            tabBarInactiveTintColor: 'gray',
            headerShown: true,
            headerTitle: '',
            headerStyle: {
              backgroundColor: '#007AFF',
              height: 60,
            },
            headerShadowVisible: false,
          })}
        >
          <Tab.Screen name="Request" component={RequestScreen} />
          <Tab.Screen name="My Packages" component={MyPackagesScreen} />
          <Tab.Screen 
            name="Messages" 
            children={({ route, navigation }) => <MessagingScreen onUnreadCountChange={setTotalUnreadCount} route={route} navigation={navigation} />} 
          />
          <Tab.Screen 
            name="Profile" 
            children={({ navigation }) => <ProfileScreen currentCustomer={currentCustomer} onLogout={handleLogout} updateCustomer={updateCustomer} navigation={navigation} />} 
          />
        </Tab.Navigator>
      </NavigationContainer>
    </StripeProvider>
  );
}

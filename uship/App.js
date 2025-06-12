import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text } from 'react-native';

// Import screens
import PackageScreen from './screens/PackageScreen';
import DeliveryScreen from './screens/DeliveryScreen';
import MessagingScreen from './screens/MessagingScreen';
import ProfileScreen from './screens/ProfileScreen';
import LoginScreen from './screens/LoginScreen';

// Import messaging service to get unread count
import { getUserConversations } from './services/messagingService';

const Tab = createBottomTabNavigator();

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);

  useEffect(() => {
    checkLoginStatus();
  }, []);

  useEffect(() => {
    if (currentUser && isLoggedIn) {
      loadUnreadCount();
      // Set up interval to periodically check for new messages
      const interval = setInterval(loadUnreadCount, 30000); // Check every 30 seconds
      return () => clearInterval(interval);
    }
  }, [currentUser, isLoggedIn]);

  const loadUnreadCount = async () => {
    if (!currentUser) return;
    
    try {
      const conversations = await getUserConversations(currentUser.id);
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

  const checkLoginStatus = async () => {
    try {
      const userData = await AsyncStorage.getItem('currentUser');
      if (userData) {
        setCurrentUser(JSON.parse(userData));
        setIsLoggedIn(true);
      }
    } catch (error) {
      console.error('Error checking login status:', error);
    }
    setLoading(false);
  };

  const handleLogin = async (user) => {
    try {
      await AsyncStorage.setItem('currentUser', JSON.stringify(user));
      setCurrentUser(user);
      setIsLoggedIn(true);
    } catch (error) {
      console.error('Error saving login:', error);
    }
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem('currentUser');
      setCurrentUser(null);
      setIsLoggedIn(false);
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const updateUser = async (updatedUser) => {
    try {
      await AsyncStorage.setItem('currentUser', JSON.stringify(updatedUser));
      setCurrentUser(updatedUser);
    } catch (error) {
      console.error('Error updating user:', error);
    }
  };

  if (loading) {
    return null; // You could add a loading screen here
  }

  if (!isLoggedIn) {
    return (
      <NavigationContainer>
        <LoginScreen onLogin={handleLogin} />
      </NavigationContainer>
    );
  }

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ focused, color, size }) => {
            let iconName;

            if (route.name === 'Request') {
              iconName = focused ? 'cube' : 'cube-outline';
              return <Ionicons name={iconName} size={size} color={color} />;
            } else if (route.name === 'Fulfill') {
              iconName = focused ? 'car' : 'car-outline';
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
        <Tab.Screen name="Request" component={PackageScreen} />
        <Tab.Screen name="Fulfill" component={DeliveryScreen} />
        <Tab.Screen 
          name="Messages" 
          children={({ route, navigation }) => <MessagingScreen onUnreadCountChange={setTotalUnreadCount} route={route} navigation={navigation} />} 
        />
        <Tab.Screen 
          name="Profile" 
          children={({ navigation }) => <ProfileScreen currentUser={currentUser} onLogout={handleLogout} updateUser={updateUser} navigation={navigation} />} 
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

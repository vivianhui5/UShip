import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, ActivityIndicator, StatusBar, Platform } from 'react-native';
import { StripeProvider } from '@stripe/stripe-react-native';

// Import screens
import RequestScreen from './screens/RequestScreen';
import MessagingScreen from './screens/MessagingScreen';
import ProfileScreen from './screens/ProfileScreen';
import LoginScreen from './screens/LoginScreen';
import ProfileCreationScreen from './screens/ProfileCreationScreen';
import MyPackagesScreen from './screens/MyPackagesScreen';

// Import AuthProvider and useAuth
import { AuthProvider, useAuth } from './context/AuthContext';

// Import messaging service to get unread count
import { getUserConversations } from './services/messagingService';

const Tab = createBottomTabNavigator();

// Main App Component that uses Auth Context
function MainApp() {
  const { currentUser, customerProfile, profileLoading } = useAuth();
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [showProfileCreation, setShowProfileCreation] = useState(false);

  useEffect(() => {
    if (customerProfile) {
      loadUnreadCount();
      // Set up interval to periodically check for new messages
      const interval = setInterval(loadUnreadCount, 30000); // Check every 30 seconds
      return () => clearInterval(interval);
    }
  }, [customerProfile]);

  const loadUnreadCount = async () => {
    if (!customerProfile) return;
    
    try {
      const conversations = await getUserConversations(customerProfile.id);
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
            right: -8,
            top: -5,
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

  const styles = {
    iconContainer: {
      width: 45,
      height: 45,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 14,
      backgroundColor: 'transparent',
    },
    iconContainerActive: {
      backgroundColor: '#007AFF',
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '600',
      color: '#333',
    },
  };

  // Show auth screens if no user or no customer profile
  if (!currentUser || (!customerProfile && !profileLoading)) {
    return (
      <StripeProvider
        publishableKey="pk_test_51RYzKlQSsXeshODw7k95HZ9anpc9YpldTnbhjndz0nihRDB6GPj9EDeVYuyL5MQ7p0WyNQDUVSpMX4iuSV7Uzxla00vJ5OVib0"
        urlScheme="boxrides"
      >
        <NavigationContainer>
          {currentUser && !customerProfile && !profileLoading ? (
            // User is authenticated but no customer profile and not loading - show profile creation
            <ProfileCreationScreen />
          ) : showProfileCreation ? (
            // User wants to sign up - show profile creation
            <ProfileCreationScreen onBackToLogin={() => setShowProfileCreation(false)} />
          ) : (
            // No user - show login/signup
            <LoginScreen onSignUp={() => setShowProfileCreation(true)} />
          )}
        </NavigationContainer>
      </StripeProvider>
    );
  }

  // Show loading while profile is being checked
  if (profileLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f5f5' }}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={{ marginTop: 10, color: '#666' }}>Loading...</Text>
      </View>
    );
  }

  // User is authenticated and has customer profile - show main app
  return (
    <>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      <StripeProvider
        publishableKey="pk_test_51RYzKlQSsXeshODw7k95HZ9anpc9YpldTnbhjndz0nihRDB6GPj9EDeVYuyL5MQ7p0WyNQDUVSpMX4iuSV7Uzxla00vJ5OVib0"
        urlScheme="boxrides"
      >
        <NavigationContainer>
          <Tab.Navigator
            screenOptions={({ route }) => ({
              tabBarIcon: ({ focused, color, size }) => {
                let iconName;

                if (route.name === 'Request') {
                  iconName = focused ? 'add' : 'add-outline';
                  return (
                    <View style={[styles.iconContainer, focused && styles.iconContainerActive]}>
                      <Ionicons name={iconName} size={24} color={focused ? '#fff' : '#007AFF'} />
                    </View>
                  );
                } else if (route.name === 'Messages') {
                  return (
                    <View style={[styles.iconContainer, focused && styles.iconContainerActive]}>
                      <MessagesTabIcon focused={focused} color={focused ? '#fff' : '#007AFF'} size={22} />
                    </View>
                  );
                } else if (route.name === 'My Packages') {
                  iconName = focused ? 'cube' : 'cube-outline';
                  return (
                    <View style={[styles.iconContainer, focused && styles.iconContainerActive]}>
                      <Ionicons name={iconName} size={22} color={focused ? '#fff' : '#007AFF'} />
                    </View>
                  );
                } else if (route.name === 'Profile') {
                  iconName = focused ? 'person' : 'person-outline';
                  return (
                    <View style={[styles.iconContainer, focused && styles.iconContainerActive]}>
                      <Ionicons name={iconName} size={22} color={focused ? '#fff' : '#007AFF'} />
                    </View>
                  );
                }
              },
              tabBarActiveTintColor: '#007AFF',
              tabBarInactiveTintColor: '#8E8E93',
              tabBarStyle: {
                backgroundColor: '#fff',
                borderTopWidth: 1,
                borderTopColor: '#E5E5EA',
                paddingBottom: Platform.OS === 'ios' ? 20 : 5,
                paddingTop: 5,
                height: Platform.OS === 'ios' ? 90 : 70,
              },
              tabBarLabelStyle: {
                fontSize: 11,
                fontWeight: '600',
                marginTop: -5,
              },
              headerShown: false, // Remove React Navigation headers since we use custom ScreenHeader
            })}
          >
            <Tab.Screen name="Request" component={RequestScreen} />
            <Tab.Screen 
              name="Messages" 
              children={({ navigation, route }) => <MessagingScreen onUnreadCountChange={setTotalUnreadCount} navigation={navigation} route={route} />}
            />
            <Tab.Screen name="My Packages" component={MyPackagesScreen} />
            <Tab.Screen 
              name="Profile" 
              children={({ navigation }) => <ProfileScreen navigation={navigation} />}
            />
          </Tab.Navigator>
        </NavigationContainer>
      </StripeProvider>
    </>
  );
}

// Root App Component with AuthProvider
export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}

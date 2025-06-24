import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert,
  FlatList,
  RefreshControl,
  Animated,
  Platform,
  Linking
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import LiveLocationTracker from '../components/LiveLocationTracker';

// Import components and utilities
import ScreenHeader from '../components/ScreenHeader';
import { getUserOrders } from '../services/orderService';
import { formatDate, formatTime } from '../utils/dateUtils';

export default function MyPackagesScreen({ navigation }) {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedPackageId, setExpandedPackageId] = useState(null);
  const [activeTab, setActiveTab] = useState('active'); // 'active' or 'delivered'

  const loadPackages = async () => {
    try {
      console.log('🔄 Starting to load packages...');
      const userDataString = await AsyncStorage.getItem('currentCustomer');
      console.log('👤 Retrieved user data from storage:', userDataString ? 'Found' : 'Not found');
      
      if (!userDataString) {
        console.log('❌ No customer data found');
        setLoading(false);
        return;
      }

      const currentCustomer = JSON.parse(userDataString);
      console.log('👤 Current customer:', {
        id: currentCustomer.id,
        username: currentCustomer.username
      });
      
      console.log('📦 Fetching orders for customer:', currentCustomer.id);
      const orders = await getUserOrders(currentCustomer.id);
      console.log('📦 Received orders:', orders.length);
      
      // Sort by status and then by creation date
      const statusOrder = {
        'on-the-way': 0,
        'picked_up': 1,
        'accepted': 2,
        'pending': 3
      };

      const sortedOrders = orders.sort((a, b) => {
        // First sort by status
        const statusA = statusOrder[a.status] ?? 5;
        const statusB = statusOrder[b.status] ?? 5;
        
        if (statusA !== statusB) {
          return statusA - statusB;
        }
        
        // If status is the same, sort by creation date (newest first)
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateB - dateA;
      });

      // Separate delivered packages and sort them by delivery time
      const deliveredOrders = orders
        .filter(order => order.status === 'delivered')
        .sort((a, b) => {
          const deliveryTimeA = a.deliveredAt?.toDate ? a.deliveredAt.toDate() : new Date(a.deliveredAt || 0);
          const deliveryTimeB = b.deliveredAt?.toDate ? b.deliveredAt.toDate() : new Date(b.deliveredAt || 0);
          return deliveryTimeB - deliveryTimeA; // Most recent first
        });

      console.log('✅ Final sorted orders:', sortedOrders.length);
      setPackages({
        active: sortedOrders,
        delivered: deliveredOrders
      });
    } catch (error) {
      console.error('❌ Error loading packages:', error);
      Alert.alert('Error', 'Failed to load your packages');
    }
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    loadPackages();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadPackages();
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return '#FFA500';
      case 'accepted':
        return '#28a745';
      case 'in_transit':
        return '#007AFF';
      case 'delivered':
        return '#6c757d';
      default:
        return '#6c757d';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending':
        return 'time-outline';
      case 'accepted':
        return 'checkmark-circle-outline';
      case 'in_transit':
        return 'car-outline';
      case 'delivered':
        return 'checkmark-done-circle-outline';
      default:
        return 'help-circle-outline';
    }
  };

  const handleMessageDriver = async (order) => {
    try {
      const { db } = await import('../config/firebase');
      const { collection, query, where, getDocs } = await import('firebase/firestore');

      // Query conversations collection to find the conversation for this order
      const conversationsRef = collection(db, 'conversations');
      const q = query(conversationsRef, where('orderId', '==', order.id));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // Get the first matching conversation
        const conversationDoc = querySnapshot.docs[0];
        const conversationData = conversationDoc.data();

        // Navigate to messaging screen with the conversation data
        navigation.navigate('Messages', {
          conversationId: conversationDoc.id,
          orderId: order.id,
          driverId: order.driverId,
          driverName: order.driverName,
          conversation: conversationData
        });
      } else {
        Alert.alert('Error', 'No conversation found for this order');
      }
    } catch (error) {
      console.error('Error finding conversation:', error);
      Alert.alert('Error', 'Failed to open conversation');
    }
  };

  const togglePackageExpansion = (packageId) => {
    setExpandedPackageId(expandedPackageId === packageId ? null : packageId);
  };

  const renderPackageItem = ({ item }) => {
    const isExpanded = expandedPackageId === item.id;
    const hasDriver = !!item.driverName;
    const isOnTheWay = item.status === 'on-the-way';
    
    return (
      <View style={styles.packageCard}>
        <TouchableOpacity 
          style={styles.packageHeader}
          onPress={() => togglePackageExpansion(item.id)}
          activeOpacity={0.7}
        >
          <View style={styles.statusContainer}>
            <Ionicons 
              name={getStatusIcon(item.status)} 
              size={20} 
              color={getStatusColor(item.status)} 
            />
            <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
              {item.status.replace('_', ' ').toUpperCase()}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.dateText}>
              {formatDate(item.createdAt)}
            </Text>
            <Ionicons 
              name={isExpanded ? "chevron-up" : "chevron-down"} 
              size={20} 
              color="#666" 
            />
          </View>
        </TouchableOpacity>
        
        <View style={styles.routeContainer}>
          <View style={styles.routePoint}>
            <Ionicons name="location" size={16} color="#007AFF" />
            <Text style={styles.addressText} numberOfLines={1}>
              {item.pickupAddress}
            </Text>
          </View>
          <View style={styles.routeLine} />
          <View style={styles.routePoint}>
            <Ionicons name="location" size={16} color="#28a745" />
            <Text style={styles.addressText} numberOfLines={1}>
              {item.destinationAddress}
            </Text>
          </View>
        </View>
        
        <View style={styles.packageDetails}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Driver:</Text>
            <Text style={styles.detailValue}>
              {item.driverName || 'Not assigned'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Price:</Text>
            <Text style={styles.detailValue}>${item.bidPrice}</Text>
          </View>
        </View>

        {/* Expanded Details */}
        {isExpanded && (
          <View style={styles.expandedDetails}>
            <View style={styles.expandedSection}>
              <Text style={styles.expandedSectionTitle}>Package Information</Text>
              <View style={styles.expandedGrid}>
                <View style={styles.expandedItem}>
                  <Ionicons name="cube-outline" size={20} color="#666" />
                  <Text style={styles.expandedLabel}>Dimensions</Text>
                  <Text style={styles.expandedValue}>
                    {item.length}" × {item.width}" × {item.height}"
                  </Text>
                </View>
                <View style={styles.expandedItem}>
                  <Ionicons name="scale-outline" size={20} color="#666" />
                  <Text style={styles.expandedLabel}>Weight</Text>
                  <Text style={styles.expandedValue}>{item.weight} lbs</Text>
                </View>
              </View>
            </View>

            {isOnTheWay && (
              <View style={styles.expandedSection}>
                <Text style={styles.expandedSectionTitle}>Live Tracking</Text>
                <LiveLocationTracker
                  orderId={item.id}
                  destinationCoords={item.destinationCoords}
                  compact={true}
                />
              </View>
            )}

            {item.deadline && (
              <View style={styles.expandedSection}>
                <Text style={styles.expandedSectionTitle}>Delivery Deadline</Text>
                <View style={styles.deadlineContainer}>
                  <Ionicons name="time-outline" size={20} color="#666" />
                  <Text style={styles.deadlineText}>
                    {formatDate(item.deadline)} at {formatTime(item.deadline)}
                  </Text>
                </View>
              </View>
            )}

            {item.notes && (
              <View style={styles.expandedSection}>
                <Text style={styles.expandedSectionTitle}>Notes</Text>
                <View style={styles.notesContainer}>
                  <Ionicons name="document-text-outline" size={20} color="#666" />
                  <Text style={styles.notesText}>{item.notes}</Text>
                </View>
              </View>
            )}

            {item.driverName && (
              <TouchableOpacity 
                style={styles.messageButton}
                onPress={() => handleMessageDriver(item)}
              >
                <Ionicons name="chatbubble-outline" size={20} color="#007AFF" />
                <Text style={styles.messageButtonText}>Message Driver</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading your packages...</Text>
      </View>
    );
  }

  const currentPackages = packages[activeTab] || [];
  const isEmpty = currentPackages.length === 0;

  return (
    <View style={styles.container}>
      <ScreenHeader 
        title="My Packages" 
        icon="cube"
        showBackground
      />

      <View style={styles.tabBarWrapper}>
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'active' && styles.activeTab]}
            onPress={() => setActiveTab('active')}
          >
            <Text style={[styles.tabText, activeTab === 'active' && styles.activeTabText]}>
              Active Packages
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'delivered' && styles.activeTab]}
            onPress={() => setActiveTab('delivered')}
          >
            <Text style={[styles.tabText, activeTab === 'delivered' && styles.activeTabText]}>
              Delivered
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {isEmpty ? (
        <View style={styles.emptyContainer}>
          <Ionicons 
            name={activeTab === 'delivered' ? "checkmark-done-circle-outline" : "cube-outline"} 
            size={64} 
            color="#ccc" 
          />
          <Text style={styles.emptyText}>
            {activeTab === 'delivered' ? 'No delivered packages' : 'No active packages'}
          </Text>
          <Text style={styles.emptySubtext}>
            {activeTab === 'delivered' 
              ? 'Your delivered packages will appear here'
              : 'Your active delivery requests will appear here'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={currentPackages}
          renderItem={renderPackageItem}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  listContainer: {
    padding: 16,
  },
  packageCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  packageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  dateText: {
    fontSize: 12,
    color: '#666',
  },
  routeContainer: {
    marginBottom: 16,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  routeLine: {
    width: 2,
    height: 20,
    backgroundColor: '#e1e5e9',
    marginLeft: 7,
  },
  addressText: {
    fontSize: 14,
    color: '#333',
    marginLeft: 8,
    flex: 1,
  },
  packageDetails: {
    borderTopWidth: 1,
    borderTopColor: '#e1e5e9',
    paddingTop: 12,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 14,
    color: '#666',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    marginTop: 8,
  },
  messageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
    marginLeft: 8,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  expandedDetails: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e1e5e9',
  },
  expandedSection: {
    marginBottom: 16,
  },
  expandedSectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  expandedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  expandedItem: {
    width: '50%',
    padding: 8,
    alignItems: 'center',
  },
  expandedLabel: {
    fontSize: 14,
    color: '#666',
    marginTop: 8,
    marginBottom: 4,
  },
  expandedValue: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  deadlineContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
  },
  deadlineText: {
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
  },
  notesContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
  },
  notesText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
    lineHeight: 24,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tabBarWrapper: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  activeTab: {
    backgroundColor: '#007AFF',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  activeTabText: {
    color: '#fff',
  },
}); 
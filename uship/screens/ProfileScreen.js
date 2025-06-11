import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert, 
  ScrollView, 
  FlatList,
  RefreshControl 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function ProfileScreen({ currentUser, onLogout }) {
  const [myOrders, setMyOrders] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' or 'deliveries'

  useEffect(() => {
    if (currentUser) {
      loadOrderHistory();
    }
  }, [currentUser]);

  const loadOrderHistory = async () => {
    try {
      const { db } = await import('../config/firebase');
      const { collection, query, where, getDocs } = await import('firebase/firestore');

      // Load orders created by user
      const ordersRef = collection(db, 'orders');
      const myOrdersQuery = query(
        ordersRef,
        where('userId', '==', currentUser.id)
      );

      const myOrdersSnapshot = await getDocs(myOrdersQuery);
      const orders = [];
      myOrdersSnapshot.forEach((doc) => {
        orders.push({
          id: doc.id,
          ...doc.data(),
        });
      });

      // Sort by pickup time first (if set), then deadline, then creation date
      orders.sort((a, b) => {
        // Get pickup times
        const pickupA = a.actualPickupTime ? new Date(a.actualPickupTime) : null;
        const pickupB = b.actualPickupTime ? new Date(b.actualPickupTime) : null;
        
        // If both have pickup times, sort by pickup time
        if (pickupA && pickupB) {
          return pickupA - pickupB;
        }
        
        // If only one has pickup time, it comes first
        if (pickupA && !pickupB) return -1;
        if (!pickupA && pickupB) return 1;
        
        // Neither has pickup time, use deadline as backup (treat as pickup time)
        const deadlineA = a.deadline ? new Date(a.deadline) : null;
        const deadlineB = b.deadline ? new Date(b.deadline) : null;
        
        // If both have deadlines, sort by deadline
        if (deadlineA && deadlineB) {
          return deadlineA - deadlineB;
        }
        
        // Orders with deadlines come first
        if (deadlineA && !deadlineB) return -1;
        if (!deadlineA && deadlineB) return 1;
        
        // If neither has deadline, sort by creation date (newest first)
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
        return dateB - dateA;
      });

      setMyOrders(orders);

      // Load deliveries accepted by user (where acceptedBy.driverId matches current user)
      const allOrdersSnapshot = await getDocs(ordersRef);
      const deliveries = [];
      allOrdersSnapshot.forEach((doc) => {
        const orderData = doc.data();
        if (orderData.acceptedBy && orderData.acceptedBy.driverId === currentUser.id) {
          deliveries.push({
            id: doc.id,
            ...orderData,
          });
        }
      });

      // Sort deliveries by pickup time first (if set), then deadline, then acceptance date
      deliveries.sort((a, b) => {
        // Get pickup times
        const pickupA = a.actualPickupTime ? new Date(a.actualPickupTime) : null;
        const pickupB = b.actualPickupTime ? new Date(b.actualPickupTime) : null;
        
        // If both have pickup times, sort by pickup time
        if (pickupA && pickupB) {
          return pickupA - pickupB;
        }
        
        // If only one has pickup time, it comes first
        if (pickupA && !pickupB) return -1;
        if (!pickupA && pickupB) return 1;
        
        // Neither has pickup time, use deadline as backup (treat as pickup time)
        const deadlineA = a.deadline ? new Date(a.deadline) : null;
        const deadlineB = b.deadline ? new Date(b.deadline) : null;
        
        // If both have deadlines, sort by deadline
        if (deadlineA && deadlineB) {
          return deadlineA - deadlineB;
        }
        
        // Orders with deadlines come first
        if (deadlineA && !deadlineB) return -1;
        if (!deadlineA && deadlineB) return 1;
        
        // If neither has deadline, sort by acceptance date (newest first)
        const dateA = a.acceptedAt?.toDate ? a.acceptedAt.toDate() : new Date(a.acceptedAt || 0);
        const dateB = b.acceptedAt?.toDate ? b.acceptedAt.toDate() : new Date(b.acceptedAt || 0);
        return dateB - dateA;
      });

      setMyDeliveries(deliveries);

    } catch (error) {
      console.error('Error loading order history:', error);
    }
    setLoading(false);
    setRefreshing(false);
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadOrderHistory();
  };

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: onLogout,
        },
      ]
    );
  };

  const formatDate = (date) => {
    if (!date) return '';
    const d = date.toDate ? date.toDate() : new Date(date);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending': return '#FFA500';
      case 'accepted': return '#28a745';
      case 'in-progress': return '#007AFF';
      case 'delivered': return '#6c757d';
      case 'cancelled': return '#dc3545';
      default: return '#6c757d';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending': return 'time-outline';
      case 'accepted': return 'checkmark-circle-outline';
      case 'in-progress': return 'car-outline';
      case 'delivered': return 'checkmark-done-outline';
      case 'cancelled': return 'close-circle-outline';
      default: return 'help-circle-outline';
    }
  };

  const renderOrderItem = ({ item: order }) => (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <Text style={styles.priceText}>${order.bidPrice}</Text>
        <View style={styles.statusContainer}>
          <Ionicons 
            name={getStatusIcon(order.status)} 
            size={16} 
            color={getStatusColor(order.status)} 
          />
          <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
            {order.status?.toUpperCase() || 'PENDING'}
          </Text>
        </View>
      </View>

      {/* Pickup Time Section - Highlighted */}
      <View style={styles.pickupTimeSection}>
        <Text style={styles.pickupTimeLabel}>📅 Pickup Time:</Text>
        {order.actualPickupTime ? (
          <Text style={styles.pickupTimeText}>
            {new Date(order.actualPickupTime).toLocaleDateString()} at {new Date(order.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </Text>
        ) : (
          <Text style={styles.pickupTimeTBD}>TBD</Text>
        )}
      </View>

      {/* Pickup Location Section - Highlighted */}
      <View style={styles.pickupLocationSection}>
        <Text style={styles.pickupLocationLabel}>📍 Pickup Location:</Text>
        <Text style={styles.pickupLocationText}>{order.pickupAddress}</Text>
      </View>
      
      <View style={styles.addressSection}>
        <Text style={styles.addressLabel}>Destination:</Text>
        <Text style={styles.addressText}>{order.destinationAddress}</Text>
      </View>
      
      <View style={styles.packageInfo}>
        <Text style={styles.dimensionsText}>
          Package Dimensions: <Text style={styles.highlightedNumbers}>{order.length}" × {order.width}" × {order.height}" • {order.weight} lbs</Text>
        </Text>
      </View>

      {order.deadline && (
        <Text style={styles.deadlineText}>
          Deadline: {new Date(order.deadline).toLocaleDateString()} {new Date(order.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
        </Text>
      )}

     
      
      {order.acceptedBy && (
        <View style={styles.driverInfo}>
          <View style={styles.driverRow}>
            <Text style={styles.driverLabel}>Driver:</Text>
            <Text style={styles.driverText}>{order.acceptedBy.driverName}</Text>
          </View>
          <Text style={styles.acceptedDateText}>Accepted: {formatDate(order.acceptedAt)}</Text>
        </View>
      )}
    </View>
  );

  const renderDeliveryItem = ({ item: delivery }) => (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <Text style={styles.priceText}>${delivery.bidPrice}</Text>
        <View style={styles.statusContainer}>
          <Ionicons 
            name={getStatusIcon(delivery.status)} 
            size={16} 
            color={getStatusColor(delivery.status)} 
          />
          <Text style={[styles.statusText, { color: getStatusColor(delivery.status) }]}>
            {delivery.status?.toUpperCase() || 'ACCEPTED'}
          </Text>
        </View>
      </View>

      {/* Pickup Time Section - Highlighted */}
      <View style={styles.pickupTimeSection}>
        <Text style={styles.pickupTimeLabel}>📅 Pickup Time:</Text>
        {delivery.actualPickupTime ? (
          <Text style={styles.pickupTimeText}>
            {new Date(delivery.actualPickupTime).toLocaleDateString()} at {new Date(delivery.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </Text>
        ) : (
          <Text style={styles.pickupTimeTBD}>TBD</Text>
        )}
      </View>

      {/* Pickup Location Section - Highlighted */}
      <View style={styles.pickupLocationSection}>
        <Text style={styles.pickupLocationLabel}>📍 Pickup Location:</Text>
        <Text style={styles.pickupLocationText}>{delivery.pickupAddress}</Text>
      </View>
      
      <View style={styles.addressSection}>
        <Text style={styles.addressLabel}>Destination:</Text>
        <Text style={styles.addressText}>{delivery.destinationAddress}</Text>
      </View>
      
      <View style={styles.packageInfo}>
        <Text style={styles.dimensionsText}>
          Package Dimensions: <Text style={styles.highlightedNumbers}>{delivery.length}" × {delivery.width}" × {delivery.height}" • {delivery.weight} lbs</Text>
        </Text>
      </View>

      {delivery.deadline && (
        <Text style={styles.deadlineText}>
          Deadline: {new Date(delivery.deadline).toLocaleDateString()} {new Date(delivery.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
        </Text>
      )}

      <View style={styles.customerInfo}>
        <Text style={styles.customerLabel}>Customer:</Text>
        <Text style={styles.customerText}>{delivery.userName}</Text>
      </View>

      <Text style={styles.dateText}>Accepted: {formatDate(delivery.acceptedAt)}</Text>
    </View>
  );

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Profile Info */}
      <View style={styles.profileSection}>
        <Text style={styles.title}>Profile</Text>
        <Text style={styles.username}>{currentUser?.username || 'User'}</Text>
        <Text style={styles.email}>{currentUser?.email}</Text>
        {currentUser?.phoneNumber && (
          <Text style={styles.phone}>{currentUser.phoneNumber}</Text>
        )}
        <Text style={styles.role}>{currentUser?.role || 'Customer'}</Text>
      </View>

      {/* Order History Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'orders' && styles.activeTab]}
          onPress={() => setActiveTab('orders')}
        >
          <Text style={[styles.tabText, activeTab === 'orders' && styles.activeTabText]}>
            My Package Requests ({myOrders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'deliveries' && styles.activeTab]}
          onPress={() => setActiveTab('deliveries')}
        >
          <Text style={[styles.tabText, activeTab === 'deliveries' && styles.activeTabText]}>
            My Delivery{'\n'}Tasks ({myDeliveries.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Order History List */}
      <View style={styles.historyContainer}>
        {activeTab === 'orders' ? (
          myOrders.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="cube-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No orders yet</Text>
              <Text style={styles.emptySubtext}>Create your first package order</Text>
            </View>
          ) : (
            <FlatList
              data={myOrders}
              keyExtractor={(item) => item.id}
              renderItem={renderOrderItem}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
            />
          )
        ) : (
          myDeliveries.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="car-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No deliveries yet</Text>
              <Text style={styles.emptySubtext}>Accept your first delivery order</Text>
            </View>
          ) : (
            <FlatList
              data={myDeliveries}
              keyExtractor={(item) => item.id}
              renderItem={renderDeliveryItem}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
            />
          )
        )}
      </View>

      {/* Options Section */}
      <View style={styles.optionsSection}>
        <TouchableOpacity style={styles.option}>
          <Ionicons name="person-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Edit Profile</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.option}>
          <Ionicons name="settings-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Delivery Settings</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.option}>
          <Ionicons name="card-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Payment Methods</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.option}>
          <Ionicons name="help-circle-outline" size={20} color="#666" />
          <Text style={styles.optionText}>Help & Support</Text>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
        
        <TouchableOpacity style={[styles.option, styles.logoutOption]} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color="#FF3B30" />
          <Text style={[styles.optionText, styles.logoutText]}>Logout</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  profileSection: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 10,
    marginBottom: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
  },
  username: {
    fontSize: 20,
    fontWeight: '600',
    color: '#007AFF',
    marginBottom: 5,
  },
  email: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  phone: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  role: {
    fontSize: 14,
    color: '#999',
    textTransform: 'capitalize',
    marginTop: 5,
  },
  optionsSection: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  optionText: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    marginLeft: 12,
  },
  logoutOption: {
    borderBottomWidth: 0,
  },
  logoutText: {
    color: '#FF3B30',
    fontWeight: 'bold',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  tab: {
    flex: 1,
    padding: 15,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#007AFF',
  },
  tabText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#666',
  },
  activeTabText: {
    color: '#007AFF',
  },
  historyContainer: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#666',
  },
  orderCard: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  priceText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 5,
  },
  addressSection: {
    marginBottom: 10,
  },
  addressLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  addressText: {
    fontSize: 16,
    color: '#666',
  },
  highlightedAddress: {
    fontWeight: 'bold',
  },
  packageInfo: {
    marginBottom: 10,
  },
  dimensionsText: {
    fontSize: 14,
    color: '#666',
  },
  highlightedNumbers: {
    fontSize: 14,
    color: '#666',
    backgroundColor: '#ffff99',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dateText: {
    fontSize: 14,
    color: '#999',
  },
  driverInfo: {
    marginTop: 5,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  driverLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 5,
  },
  driverText: {
    fontSize: 16,
    color: '#007AFF',
  },
  acceptedDateText: {
    fontSize: 14,
    color: '#999',
    marginTop: 2,
  },
  customerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
  },
  customerLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 5,
  },
  customerText: {
    fontSize: 16,
    color: '#666',
  },
  pickupTimeSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    backgroundColor: '#f8f9ff',
    padding: 8,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  pickupTimeLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 8,
  },
  pickupTimeText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
  },
  pickupTimeTBD: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FF9500',
    fontStyle: 'italic',
  },
  pickupLocationSection: {
    marginBottom: 8,
    backgroundColor: '#f8f9ff',
    padding: 8,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  pickupLocationLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  pickupLocationText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    lineHeight: 22,
    flexWrap: 'wrap',
  },
  deadlineText: {
    fontSize: 14,
    color: '#999',
  },
}); 
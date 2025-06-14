import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert, 
  ScrollView, 
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  RefreshControl
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ScreenHeader from '../components/ScreenHeader';

export default function ProfileScreen({ currentCustomer, onLogout, updateCustomer, navigation }) {
  // Edit profile modal states
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    username: '',
    email: '',
    phoneNumber: '',
    address: {
      street: '',
      city: '',
      state: '',
      zipCode: '',
      coordinates: {
        latitude: 0,
        longitude: 0
          }
        }
      });
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (currentCustomer) {
      setProfileForm({
        username: currentCustomer.username || '',
        email: currentCustomer.email || '',
        phoneNumber: currentCustomer.phoneNumber || '',
        address: currentCustomer.address || {
          street: '',
          city: '',
          state: '',
          zipCode: '',
          coordinates: {
            latitude: 0,
            longitude: 0
          }
        }
      });
    }
  }, [currentCustomer]);

  const handleEditProfile = () => {
    setProfileForm({
      username: currentCustomer.username || '',
      email: currentCustomer.email || '',
      phoneNumber: currentCustomer.phoneNumber || '',
      address: currentCustomer.address || {
        street: '',
        city: '',
        state: '',
        zipCode: '',
        coordinates: {
          latitude: 0,
          longitude: 0
        }
      }
    });
    setShowEditProfileModal(true);
  };

  const handleSaveProfile = async () => {
    if (!profileForm.username || !profileForm.email) {
      Alert.alert('Error', 'Username and email are required');
      return;
    }

    setEditingProfile(true);
    
    try {
      const { db } = await import('../config/firebase');
      const { doc, updateDoc } = await import('firebase/firestore');

      // Update in Firestore
      await updateDoc(doc(db, 'customers', currentCustomer.id), {
        username: profileForm.username,
        email: profileForm.email,
        phoneNumber: profileForm.phoneNumber,
        address: profileForm.address,
        updatedAt: new Date()
      });

      // Update local storage
      const updatedCustomer = {
        ...currentCustomer,
        username: profileForm.username,
        email: profileForm.email,
        phoneNumber: profileForm.phoneNumber,
        address: profileForm.address
      };
      
      await AsyncStorage.setItem('currentCustomer', JSON.stringify(updatedCustomer));
      updateCustomer(updatedCustomer);

      Alert.alert('Success', 'Profile updated successfully');
              setShowEditProfileModal(false);
    } catch (error) {
      console.error('Error updating profile:', error);
      Alert.alert('Error', 'Failed to update profile');
    }
    
    setEditingProfile(false);
  };

  const closeEditProfileModal = () => {
    setShowEditProfileModal(false);
    setProfileForm({
      username: '',
      email: '',
      phoneNumber: '',
      address: {
        street: '',
        city: '',
        state: '',
        zipCode: '',
        coordinates: {
          latitude: 0,
          longitude: 0
        }
      }
    });
  };

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      // Refresh profile data if needed
      const userDataString = await AsyncStorage.getItem('currentCustomer');
      if (userDataString) {
        const userData = JSON.parse(userDataString);
        updateCustomer(userData);
      }
    } catch (error) {
      console.error('Error refreshing profile:', error);
    } finally {
      setRefreshing(false);
    }
  }, []);
    
    return (
    <View style={styles.container}>
      <ScreenHeader
        icon="person-outline"
        title="Profile"
        subtitle="Manage your account settings and preferences."
      />

      <ScrollView 
        style={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#007AFF']}
            tintColor="#007AFF"
          />
        }
      >
        {/* Profile Info Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="person-outline" size={24} color="#007AFF" />
            <Text style={styles.sectionTitle}>Profile Information</Text>
                </View>

          <View style={styles.profileInfo}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Username</Text>
              <Text style={styles.infoValue}>{currentCustomer?.username || 'Not set'}</Text>
      </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue}>{currentCustomer?.email || 'Not set'}</Text>
      </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Phone</Text>
              <Text style={styles.infoValue}>{currentCustomer?.phoneNumber || 'Not set'}</Text>
      </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Address</Text>
              <Text style={styles.infoValue}>
                {currentCustomer?.address?.street ? 
                  `${currentCustomer.address.street}, ${currentCustomer.address.city}, ${currentCustomer.address.state} ${currentCustomer.address.zipCode}` : 
                  'Not set'}
          </Text>
      </View>
      </View>
      
          <TouchableOpacity
            style={styles.editButton}
          onPress={handleEditProfile}
        >
            <Ionicons name="pencil" size={20} color="#fff" />
            <Text style={styles.editButtonText}>Edit Profile</Text>
        </TouchableOpacity>
      </View>

        {/* Logout Section */}
        <View style={styles.section}>
              <TouchableOpacity
            style={styles.logoutButton}
            onPress={onLogout}
              >
            <Ionicons name="log-out-outline" size={20} color="#dc3545" />
            <Text style={styles.logoutButtonText}>Logout</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={showEditProfileModal}
        animationType="slide"
        transparent={true}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={closeEditProfileModal}>
                <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>
          </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Username</Text>
                <TextInput
                style={styles.input}
                  value={profileForm.username}
                onChangeText={(text) => setProfileForm({ ...profileForm, username: text })}
                placeholder="Enter username"
                />
              </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Email</Text>
                <TextInput
                style={styles.input}
                  value={profileForm.email}
                onChangeText={(text) => setProfileForm({ ...profileForm, email: text })}
                placeholder="Enter email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Phone Number</Text>
                <TextInput
                style={styles.input}
                  value={profileForm.phoneNumber}
                onChangeText={(text) => setProfileForm({ ...profileForm, phoneNumber: text })}
                placeholder="Enter phone number"
                  keyboardType="phone-pad"
                />
              </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Street Address</Text>
              <TextInput
                style={styles.input}
                value={profileForm.address.street}
                onChangeText={(text) => setProfileForm({
                  ...profileForm,
                  address: { ...profileForm.address, street: text }
                })}
                placeholder="Enter street address"
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>City</Text>
              <TextInput
                style={styles.input}
                value={profileForm.address.city}
                onChangeText={(text) => setProfileForm({
                  ...profileForm,
                  address: { ...profileForm.address, city: text }
                })}
                placeholder="Enter city"
              />
                </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>State</Text>
              <TextInput
                style={styles.input}
                value={profileForm.address.state}
                onChangeText={(text) => setProfileForm({
                  ...profileForm,
                  address: { ...profileForm.address, state: text }
                })}
                placeholder="Enter state"
              />
              </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>ZIP Code</Text>
              <TextInput
                style={styles.input}
                value={profileForm.address.zipCode}
                onChangeText={(text) => setProfileForm({
                  ...profileForm,
                  address: { ...profileForm.address, zipCode: text }
                })}
                placeholder="Enter ZIP code"
                keyboardType="numeric"
              />
            </View>

            <TouchableOpacity
              style={[styles.saveButton, editingProfile && styles.saveButtonDisabled]}
              onPress={handleSaveProfile}
              disabled={editingProfile}
            >
              {editingProfile ? (
                <Text style={styles.saveButtonText}>Saving...</Text>
              ) : (
                <Text style={styles.saveButtonText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    flex: 1,
  },
  section: {
    backgroundColor: '#fff',
    marginTop: 20,
    padding: 20,
    borderRadius: 10,
    marginHorizontal: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginLeft: 10,
  },
  profileInfo: {
    marginBottom: 20,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  infoLabel: {
    fontSize: 16,
    color: '#666',
  },
  infoValue: {
    fontSize: 16,
    color: '#333',
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
    marginLeft: 10,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
  },
  editButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#dc3545',
  },
  logoutButtonText: {
    color: '#dc3545',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  formGroup: {
    marginBottom: 15,
  },
  label: {
    fontSize: 16,
    color: '#666',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  saveButton: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
}); 
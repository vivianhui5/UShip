import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

export const getCustomerProfile = async (customerId) => {
  try {
    const customerRef = doc(db, 'customers', customerId);
    const docSnap = await getDoc(customerRef);
    
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() };
    } else {
      return null; // Profile doesn't exist
    }
  } catch (error) {
    console.error('Error fetching customer profile:', error);
    throw error;
  }
};

export const updateCustomerProfile = async (customerId, updateData) => {
  try {
    const customerRef = doc(db, 'customers', customerId);
    await updateDoc(customerRef, {
      ...updateData,
      updatedAt: new Date()
    });
  } catch (error) {
    console.error('Error updating customer profile:', error);
    throw error;
  }
};

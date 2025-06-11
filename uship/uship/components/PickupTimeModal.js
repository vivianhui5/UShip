import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView,
  Modal,
  Dimensions,
  SafeAreaView,
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

const PickupTimeModal = ({ 
  visible,
  onClose,
  ordersForConversation,
  selectedOrders,
  onToggleOrderSelection,
  onSelectAllOrders,
  loadingOrders,
  onSchedulePickup,
  pickupDateTime,
  onPickupDateTimeChange
}) => {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  // Time picker states
  const [selectedHour, setSelectedHour] = useState(12);
  const [selectedMinute, setSelectedMinute] = useState(0);
  const [isAM, setIsAM] = useState(true);

  // Update time picker values when pickupDateTime changes
  useEffect(() => {
    if (pickupDateTime) {
      const hours24 = pickupDateTime.getHours();
      const minutes = pickupDateTime.getMinutes();
      
      setSelectedHour(hours24 === 0 ? 12 : hours24 > 12 ? hours24 - 12 : hours24);
      setSelectedMinute(minutes);
      setIsAM(hours24 < 12);
    }
  }, [pickupDateTime]);

  const formatDate = (date) => {
    if (!date) return '';
    
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    
    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (date.toDateString() === tomorrow.toDateString()) {
      return 'Tomorrow';
    } else {
      return date.toLocaleDateString('en-US', { 
        weekday: 'short', 
        month: 'short', 
        day: 'numeric' 
      });
    }
  };

  const formatTime = (date) => {
    if (!date) return '';
    
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  // Calendar generation
  const generateCalendar = (month) => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    
    const firstDay = new Date(year, monthIndex, 1);
    const lastDay = new Date(year, monthIndex + 1, 0);
    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - firstDay.getDay());
    
    const weeks = [];
    const currentDate = new Date(startDate);
    
    for (let week = 0; week < 6; week++) {
      const days = [];
      for (let day = 0; day < 7; day++) {
        days.push(new Date(currentDate));
        currentDate.setDate(currentDate.getDate() + 1);
      }
      weeks.push(days);
      if (currentDate > lastDay && currentDate.getDay() === 0) break;
    }
    
    return weeks;
  };

  const isDateSelectable = (date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date >= today;
  };

  const isDateInCurrentMonth = (date, month) => {
    return date.getMonth() === month.getMonth() && date.getFullYear() === month.getFullYear();
  };

  const handleDateSelect = (date) => {
    if (!isDateSelectable(date)) return;
    
    const newDate = new Date(pickupDateTime || new Date());
    newDate.setFullYear(date.getFullYear());
    newDate.setMonth(date.getMonth());
    newDate.setDate(date.getDate());
    onPickupDateTimeChange(newDate);
    setShowDatePicker(false);
  };

  const handleTimeConfirm = () => {
    const newDate = new Date(pickupDateTime || new Date());
    const hours24 = isAM ? 
      (selectedHour === 12 ? 0 : selectedHour) : 
      (selectedHour === 12 ? 12 : selectedHour + 12);
    
    newDate.setHours(hours24, selectedMinute, 0, 0);
    onPickupDateTimeChange(newDate);
    setShowTimePicker(false);
  };

  const navigateMonth = (direction) => {
    const newMonth = new Date(currentMonth);
    newMonth.setMonth(newMonth.getMonth() + direction);
    setCurrentMonth(newMonth);
  };

  // Generate hours (1-12) and minutes (0, 15, 30, 45)
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = [0, 15, 30, 45];

  const SimpleScroller = ({ items, selectedValue, onValueChange, renderItem }) => {
    const scrollRef = useRef();
    const ITEM_HEIGHT = 50;
    const CONTAINER_HEIGHT = 200;

    // Initialize scroll position to selected value
    useEffect(() => {
      if (scrollRef.current && selectedValue !== undefined) {
        const selectedIndex = items.findIndex(item => item === selectedValue);
        if (selectedIndex !== -1) {
          const scrollToY = selectedIndex * ITEM_HEIGHT;
          scrollRef.current.scrollTo({ y: scrollToY, animated: false });
        }
      }
    }, [items, selectedValue]);

    const handleScrollEnd = (event) => {
      const scrollY = event.nativeEvent.contentOffset.y;
      const centerIndex = Math.round(scrollY / ITEM_HEIGHT);
      const clampedIndex = Math.max(0, Math.min(centerIndex, items.length - 1));
      
      if (items[clampedIndex] !== selectedValue) {
        onValueChange(items[clampedIndex]);
      }
    };

    return (
      <View style={styles.simpleScrollerContainer}>
        <View style={styles.centerHighlight} />
        
        <ScrollView 
          ref={scrollRef}
          style={styles.simpleScroller}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          onMomentumScrollEnd={handleScrollEnd}
          contentContainerStyle={{
            paddingTop: (CONTAINER_HEIGHT - ITEM_HEIGHT) / 2,
            paddingBottom: (CONTAINER_HEIGHT - ITEM_HEIGHT) / 2,
          }}
        >
          {items.map((item, index) => (
            <View
              key={index}
              style={[styles.scrollerItem, { height: ITEM_HEIGHT }]}
            >
              <Text style={styles.scrollerItemText}>
                {renderItem ? renderItem(item) : item}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const handleSchedulePickup = () => {
    if (selectedOrders.length === 0) {
      Alert.alert('Error', 'Please select at least one order');
      return;
    }

    if (!pickupDateTime) {
      Alert.alert('Error', 'Please select a pickup date and time');
      return;
    }

    if (pickupDateTime <= new Date()) {
      Alert.alert('Error', 'Pickup time must be in the future');
      return;
    }

    onSchedulePickup();
  };

  const calendar = generateCalendar(currentMonth);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onClose}>
            <Ionicons name="arrow-back" size={24} color="#007AFF" />
          </TouchableOpacity>
          <Text style={styles.title}>Schedule Pickup Time</Text>
          <View style={styles.headerSpacer} />
        </View>

        {loadingOrders ? (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Loading orders...</Text>
          </View>
        ) : (
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Orders Selection */}
            <View style={styles.ordersSection}>
              <View style={styles.ordersSectionHeader}>
                <Text style={styles.sectionTitle}>Select Orders:</Text>
                <TouchableOpacity
                  style={styles.selectAllButton}
                  onPress={onSelectAllOrders}
                >
                  <Text style={styles.selectAllText}>
                    {selectedOrders.length === ordersForConversation.length ? 'Deselect All' : 'Select All'}
                  </Text>
                </TouchableOpacity>
              </View>

              {ordersForConversation.length === 0 ? (
                <View style={styles.noOrdersContainer}>
                  <Text style={styles.noOrdersText}>No orders found between you and this user</Text>
                </View>
              ) : (
                <ScrollView
                  style={styles.ordersList}
                  nestedScrollEnabled={true}
                  showsVerticalScrollIndicator={false}
                >
                  {ordersForConversation.map((order) => (
                    <TouchableOpacity
                      key={order.id}
                      style={styles.orderCard}
                      onPress={() => onToggleOrderSelection(order.id)}
                    >
                      <View style={styles.orderCheckbox}>
                        <View style={[
                          styles.checkbox,
                          selectedOrders.includes(order.id) && styles.checkboxSelected
                        ]}>
                          {selectedOrders.includes(order.id) && (
                            <Ionicons name="checkmark" size={16} color="#fff" />
                          )}
                        </View>
                      </View>
                      <View style={styles.orderDetails}>
                        <Text style={styles.orderPrice}>${order.bidPrice}</Text>
                        <Text style={styles.orderRoute}>From: {order.pickupAddress}</Text>
                        <Text style={styles.orderRoute}>To: {order.destinationAddress}</Text>
                        <Text style={styles.orderPackage}>{order.packageDescription}</Text>
                        {order.deadline && (
                          <Text style={styles.orderDeadline}>
                            Deadline: {new Date(order.deadline).toLocaleDateString()} {new Date(order.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                          </Text>
                        )}
                        {order.actualPickupTime && (
                          <Text style={styles.existingPickupTime}>
                            ✅ Pickup scheduled: {new Date(order.actualPickupTime).toLocaleDateString()} {new Date(order.actualPickupTime).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Date & Time Selection */}
            <View style={styles.dateTimeSection}>
              <Text style={styles.sectionTitle}>Pickup Date & Time:</Text>
              
              <View style={styles.pickerContainer}>
                {/* Date Selection */}
                <TouchableOpacity
                  style={styles.pickerButton}
                  onPress={() => setShowDatePicker(true)}
                >
                  <View style={styles.pickerContent}>
                    <Ionicons name="calendar-outline" size={20} color="#007AFF" />
                    <Text style={styles.pickerLabel}>Date</Text>
                    <Text style={styles.pickerValue}>
                      {pickupDateTime ? formatDate(pickupDateTime) : 'Select date'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#999" />
                </TouchableOpacity>
                
                {/* Time Selection */}
                <TouchableOpacity
                  style={styles.pickerButton}
                  onPress={() => setShowTimePicker(true)}
                >
                  <View style={styles.pickerContent}>
                    <Ionicons name="time-outline" size={20} color="#007AFF" />
                    <Text style={styles.pickerLabel}>Time</Text>
                    <Text style={styles.pickerValue}>
                      {pickupDateTime ? formatTime(pickupDateTime) : 'Select time'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#999" />
                </TouchableOpacity>
                
                {pickupDateTime && (
                  <View style={styles.summaryContainer}>
                    <Text style={styles.summaryText}>
                      📅 Pickup scheduled for: {formatDate(pickupDateTime)} at {formatTime(pickupDateTime)}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Schedule Button */}
            <TouchableOpacity
              style={[
                styles.scheduleButton,
                (selectedOrders.length === 0 || !pickupDateTime) && styles.scheduleButtonDisabled
              ]}
              onPress={handleSchedulePickup}
              disabled={selectedOrders.length === 0 || !pickupDateTime}
            >
              <Text style={styles.scheduleButtonText}>
                📅 Schedule Pickup ({selectedOrders.length} order{selectedOrders.length !== 1 ? 's' : ''})
              </Text>
            </TouchableOpacity>
          </ScrollView>
        )}

        {/* Calendar Modal */}
        <Modal
          visible={showDatePicker}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowDatePicker(false)}
          presentationStyle="overFullScreen"
        >
          <View style={styles.fullScreenModalOverlay}>
            <SafeAreaView style={styles.modalContainer}>
              <View style={styles.calendarModal}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Date</Text>
                  <TouchableOpacity
                    onPress={() => setShowDatePicker(false)}
                    style={styles.closeButton}
                  >
                    <Ionicons name="close" size={24} color="#666" />
                  </TouchableOpacity>
                </View>
                
                {/* Calendar Header */}
                <View style={styles.calendarHeader}>
                  <TouchableOpacity onPress={() => navigateMonth(-1)} style={styles.navButton}>
                    <Ionicons name="chevron-back" size={24} color="#007AFF" />
                  </TouchableOpacity>
                  <Text style={styles.monthYear}>
                    {currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </Text>
                  <TouchableOpacity onPress={() => navigateMonth(1)} style={styles.navButton}>
                    <Ionicons name="chevron-forward" size={24} color="#007AFF" />
                  </TouchableOpacity>
                </View>

                {/* Days of week header */}
                <View style={styles.daysHeader}>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <Text key={day} style={styles.dayHeaderText}>{day}</Text>
                  ))}
                </View>

                {/* Calendar Grid */}
                <ScrollView style={styles.calendarGrid}>
                  {calendar.map((week, weekIndex) => (
                    <View key={weekIndex} style={styles.weekRow}>
                      {week.map((date, dayIndex) => {
                        const isSelectable = isDateSelectable(date);
                        const isInMonth = isDateInCurrentMonth(date, currentMonth);
                        const isSelected = pickupDateTime && date.toDateString() === pickupDateTime.toDateString();
                        const isToday = date.toDateString() === new Date().toDateString();
                        
                        return (
                          <TouchableOpacity
                            key={dayIndex}
                            style={[
                              styles.dayCell,
                              !isInMonth && styles.otherMonthDay,
                              !isSelectable && styles.disabledDay,
                              isSelected && styles.selectedDay,
                              isToday && !isSelected && styles.todayDay
                            ]}
                            onPress={() => handleDateSelect(date)}
                            disabled={!isSelectable}
                          >
                            <Text style={[
                              styles.dayText,
                              !isInMonth && styles.otherMonthText,
                              !isSelectable && styles.disabledText,
                              isSelected && styles.selectedDayText,
                              isToday && !isSelected && styles.todayText
                            ]}>
                              {date.getDate()}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </ScrollView>
              </View>
            </SafeAreaView>
          </View>
        </Modal>

        {/* Time Picker Modal */}
        <Modal
          visible={showTimePicker}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowTimePicker(false)}
          presentationStyle="overFullScreen"
        >
          <View style={styles.fullScreenModalOverlay}>
            <SafeAreaView style={styles.modalContainer}>
              <View style={styles.timeModal}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Time</Text>
                  <TouchableOpacity
                    onPress={() => setShowTimePicker(false)}
                    style={styles.closeButton}
                  >
                    <Ionicons name="close" size={24} color="#666" />
                  </TouchableOpacity>
                </View>
                
                <View style={styles.timePickerContainer}>
                  {/* Hour Scroller */}
                  <View style={styles.timeColumn}>
                    <Text style={styles.timeLabel}>Hour</Text>
                    <SimpleScroller
                      items={hours}
                      selectedValue={selectedHour}
                      onValueChange={setSelectedHour}
                    />
                  </View>

                  {/* Minute Scroller */}
                  <View style={styles.timeColumn}>
                    <Text style={styles.timeLabel}>Min</Text>
                    <SimpleScroller
                      items={minutes}
                      selectedValue={selectedMinute}
                      onValueChange={setSelectedMinute}
                    />
                  </View>

                  {/* AM/PM Toggle */}
                  <View style={styles.timeColumn}>
                    <Text style={styles.timeLabel}>Period</Text>
                    <View style={styles.ampmContainer}>
                      <TouchableOpacity
                        style={[styles.ampmButton, isAM && styles.selectedAmPm]}
                        onPress={() => setIsAM(true)}
                      >
                        <Text style={[styles.ampmText, isAM && styles.selectedAmPmText]}>AM</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.ampmButton, !isAM && styles.selectedAmPm]}
                        onPress={() => setIsAM(false)}
                      >
                        <Text style={[styles.ampmText, !isAM && styles.selectedAmPmText]}>PM</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                <TouchableOpacity style={styles.confirmButton} onPress={handleTimeConfirm}>
                  <Text style={styles.confirmButtonText}>Confirm Time</Text>
                </TouchableOpacity>
              </View>
            </SafeAreaView>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#fff',
  },
  backButton: {
    padding: 8,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#333',
  },
  headerSpacer: {
    width: 40,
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
  content: {
    flex: 1,
    padding: 16,
  },
  ordersSection: {
    marginBottom: 20,
  },
  ordersSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  selectAllButton: {
    padding: 8,
  },
  selectAllText: {
    fontSize: 14,
    color: '#007AFF',
    fontWeight: 'bold',
  },
  noOrdersContainer: {
    padding: 20,
    alignItems: 'center',
  },
  noOrdersText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  ordersList: {
    maxHeight: 300,
  },
  orderCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  orderCheckbox: {
    marginRight: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  orderDetails: {
    flex: 1,
  },
  orderPrice: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  orderRoute: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  orderPackage: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  orderDeadline: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  existingPickupTime: {
    fontSize: 12,
    color: '#007AFF',
  },
  dateTimeSection: {
    marginBottom: 20,
  },
  pickerContainer: {
    gap: 12,
  },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#f8f9ff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e7ff',
  },
  pickerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  pickerLabel: {
    fontSize: 14,
    color: '#666',
    marginLeft: 8,
    marginRight: 8,
    minWidth: 40,
  },
  pickerValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#007AFF',
    flex: 1,
  },
  summaryContainer: {
    backgroundColor: '#e8f4fd',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
    marginTop: 8,
  },
  summaryText: {
    fontSize: 14,
    color: '#0056b3',
    fontWeight: '500',
  },
  scheduleButton: {
    backgroundColor: '#28a745',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
  scheduleButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
    elevation: 0,
  },
  scheduleButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
  },
  fullScreenModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  calendarModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    maxHeight: height * 0.8,
  },
  timeModal: {
    backgroundColor: '#fff',
    borderRadius: 20,
    maxHeight: height * 0.6,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 4,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  navButton: {
    padding: 8,
  },
  monthYear: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  daysHeader: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  dayHeaderText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  calendarGrid: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 5,
  },
  dayCell: {
    flex: 1,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    margin: 2,
  },
  selectedDay: {
    backgroundColor: '#007AFF',
  },
  todayDay: {
    backgroundColor: '#f0f8ff',
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  otherMonthDay: {
    opacity: 0.3,
  },
  disabledDay: {
    opacity: 0.2,
  },
  dayText: {
    fontSize: 16,
    color: '#333',
  },
  selectedDayText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  todayText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  otherMonthText: {
    color: '#999',
  },
  disabledText: {
    color: '#ccc',
  },
  timePickerContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 20,
    justifyContent: 'space-between',
  },
  timeColumn: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  timeLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
    textAlign: 'center',
  },
  simpleScrollerContainer: {
    height: 200,
    width: 80,
    position: 'relative',
  },
  simpleScroller: {
    flex: 1,
  },
  centerHighlight: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    height: 50,
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    borderWidth: 2,
    borderColor: '#007AFF',
    borderRadius: 8,
    marginTop: -25,
    zIndex: 1,
    pointerEvents: 'none',
  },
  scrollerItem: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  scrollerItemText: {
    fontSize: 18,
    fontWeight: '500',
    color: '#333',
    textAlign: 'center',
  },
  ampmContainer: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 0,
  },
  ampmButton: {
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    minWidth: 60,
    alignItems: 'center',
    height: 50,
    justifyContent: 'center',
    marginVertical: 2,
  },
  selectedAmPm: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  ampmText: {
    fontSize: 16,
    color: '#333',
  },
  selectedAmPmText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  confirmButton: {
    backgroundColor: '#007AFF',
    marginHorizontal: 20,
    marginBottom: 20,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

export default PickupTimeModal; 
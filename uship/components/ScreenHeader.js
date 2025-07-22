import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const ScreenHeader = ({ 
  icon, 
  title, 
  subtitle, 
  style,
  showBackground = true,
  rightComponent,
  showBackButton,
  onBackPress
}) => {
  return (
    <View style={[
      styles.header, 
      showBackground && styles.headerBackground,
      style
    ]}>
      <View style={styles.headerContent}>
        {(icon || showBackButton) && (
          showBackButton ? (
            <TouchableOpacity onPress={onBackPress} style={styles.backButton}>
              <Ionicons 
                name="chevron-back" 
                size={28} 
                color="#007AFF" 
                style={styles.headerIcon} 
              />
            </TouchableOpacity>
          ) : (
            <Ionicons 
              name={icon} 
              size={28} 
              color="#007AFF" 
              style={styles.headerIcon} 
            />
          )
        )}
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {subtitle && (
            <Text style={styles.subtitle}>{subtitle}</Text>
          )}
        </View>
        {rightComponent && (
          <View style={styles.rightComponent}>
            {rightComponent}
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 25,
  },
  headerBackground: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginTop: 60,
    marginBottom: 20,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIcon: {
    marginRight: 15,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 4,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  rightComponent: {
    marginLeft: 15,
  },
  backButton: {
    padding: 5,
    marginRight: 10,
    marginLeft: -5,
  },
});

export default ScreenHeader; 
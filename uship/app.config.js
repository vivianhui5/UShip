import 'dotenv/config';

export default {
  expo: {
    name: "uship",
    slug: "uship", 
    version: "1.0.0",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "light",
    newArchEnabled: true,
    splash: {
      image: "./assets/splash-icon.png",
      resizeMode: "contain",
      backgroundColor: "#ffffff"
    },
    ios: {
      supportsTablet: true,
      infoPlist: {
        NSLocationWhenInUseUsageDescription: "UShip needs location access to provide live delivery tracking to customers.",
        NSLocationAlwaysAndWhenInUseUsageDescription: "UShip needs location access to provide live delivery tracking to customers even when the app is in the background.",
        NSLocationAlwaysUsageDescription: "UShip needs location access to provide live delivery tracking to customers even when the app is in the background.",
        UIBackgroundModes: [
          "location"
        ]
      },
      bundleIdentifier: "com.vivianhui.uship",
      config: {
        googleMapsApiKey: process.env.GOOGLE_PLACES_API_KEY
      }
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#ffffff"
      },
      edgeToEdgeEnabled: true,
      permissions: [
        "ACCESS_FINE_LOCATION",
        "ACCESS_COARSE_LOCATION", 
        "ACCESS_BACKGROUND_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.ACCESS_BACKGROUND_LOCATION"
      ],
      config: {
        googleMaps: {
          apiKey: process.env.GOOGLE_PLACES_API_KEY
        }
      }
    },
    web: {
      favicon: "./assets/favicon.png"
    },
    plugins: [
      "expo-dev-client",
      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission: "Allow UShip to use your location to provide live delivery tracking to customers.",
          locationAlwaysPermission: "Allow UShip to use your location to provide live delivery tracking to customers.",
          locationWhenInUsePermission: "Allow UShip to use your location to provide live delivery tracking to customers.",
          isIosBackgroundLocationEnabled: true,
          isAndroidBackgroundLocationEnabled: true
        }
      ],
      "expo-task-manager"
    ],
    extra: {
      eas: {
        projectId: "5956b489-c39f-496d-b167-4f1b76b8e71c"
      },
      // Expose environment variables to the app
      googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY,
      stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
      stripeSecretKey: process.env.STRIPE_SECRET_KEY,
    }
  }
};
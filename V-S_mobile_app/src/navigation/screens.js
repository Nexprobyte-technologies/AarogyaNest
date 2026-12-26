import LandingScreen from '../screens/LandingScreen.js';
import OnboardingScreen from '../screens/OnboardingScreen.js';
import RoleSelectScreen from '../screens/RoleSelectScreen.js';
import LoginScreen from '../screens/LoginScreen.js';
import RegisterScreen from '../screens/RegisterScreen.js';
import NotificationsScreen from '../screens/NotificationsScreen.js';
import PartnerSettingsScreen from '../screens/PartnerSettingsScreen.js';
import CustomerHomeScreen from '../screens/customer/CustomerHomeScreen.js';
import CustomerProfileScreen from '../screens/customer/CustomerProfileScreen.js';
import CustomerSettingsScreen from '../screens/customer/CustomerSettingsScreen.js';
import {
  CategoryGroupsScreen,
  GroupServicesScreen,
  ServiceDetailScreen,
} from '../screens/customer/CatalogScreens.js';
import { BookingScreen, BookingSuccessScreen } from '../screens/customer/BookingScreens.js';
import { BookingsScreen, BookingDetailScreen } from '../screens/customer/BookingsScreens.js';
import VendorHomeScreen from '../screens/vendor/VendorHomeScreen.js';
import VendorSubscriptionScreen from '../screens/vendor/VendorSubscriptionScreen.js';
import VendorBookingsScreen from '../screens/vendor/VendorBookingsScreen.js';
import VendorStaffScreen from '../screens/vendor/VendorStaffScreen.js';
import {
  VendorEarningsScreen,
  VendorExtraHoursScreen,
  VendorReportsScreen,
} from '../screens/vendor/VendorMoreScreens.js';
import StaffHomeScreen from '../screens/staff/StaffHomeScreen.js';
import StaffWorksScreen from '../screens/staff/StaffWorksScreen.js';
import StaffDutiesScreen from '../screens/staff/StaffDutiesScreen.js';
import { StaffExtraHoursScreen, StaffReportsScreen } from '../screens/staff/StaffMoreScreens.js';

/**
 * Screen registry consumed by App.js. Navigation is state-based (see NavContext),
 * so every screen simply receives `{ params }`.
 */
export const SCREENS = {
  // shared
  Landing: LandingScreen,
  Onboarding: OnboardingScreen,
  RoleSelect: RoleSelectScreen,
  Login: LoginScreen,
  Register: RegisterScreen,
  Notifications: NotificationsScreen,
  PartnerSettings: PartnerSettingsScreen,

  // customer
  CustomerHome: CustomerHomeScreen,
  CustomerProfile: CustomerProfileScreen,
  CustomerSettings: CustomerSettingsScreen,
  CategoryGroups: CategoryGroupsScreen,
  GroupServices: GroupServicesScreen,
  ServiceDetail: ServiceDetailScreen,
  Booking: BookingScreen,
  BookingSuccess: BookingSuccessScreen,
  Bookings: BookingsScreen,
  BookingDetail: BookingDetailScreen,

  // vendor partner
  VendorHome: VendorHomeScreen,
  VendorSubscription: VendorSubscriptionScreen,
  VendorBookings: VendorBookingsScreen,
  VendorStaff: VendorStaffScreen,
  VendorEarnings: VendorEarningsScreen,
  VendorExtraHours: VendorExtraHoursScreen,
  VendorReports: VendorReportsScreen,

  // staff partner
  StaffHome: StaffHomeScreen,
  StaffWorks: StaffWorksScreen,
  StaffDuties: StaffDutiesScreen,
  StaffExtraHours: StaffExtraHoursScreen,
  StaffReports: StaffReportsScreen,
};

export default SCREENS;

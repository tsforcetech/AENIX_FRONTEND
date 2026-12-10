import { createRoute } from '@tanstack/react-router';
import type { AppParentRoute } from '@/app/routes-base';
import { DeliveriesPage } from './DeliveriesPage';
import { InboxPage } from './InboxPage';
import { NotificationSetupPage } from './NotificationSetupPage';
import { PreferencesPage } from './PreferencesPage';

/** Notifications inbox, own preferences and notification administration (FE-INT-07-A). */
export function notificationsRoutes(parent: AppParentRoute) {
  return [
    createRoute({ getParentRoute: () => parent, path: 'notifications', component: InboxPage }),
    createRoute({
      getParentRoute: () => parent,
      path: 'notifications/preferences',
      component: PreferencesPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'admin/notification-setup',
      component: NotificationSetupPage,
    }),
    createRoute({
      getParentRoute: () => parent,
      path: 'admin/notification-deliveries',
      component: DeliveriesPage,
    }),
  ];
}

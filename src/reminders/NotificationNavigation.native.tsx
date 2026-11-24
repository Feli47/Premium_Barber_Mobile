import {
  DEFAULT_ACTION_IDENTIFIER, addNotificationResponseReceivedListener,
  clearLastNotificationResponse, getLastNotificationResponse, type NotificationResponse,
} from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useConnection } from '../agenda/context';
import { reminderRoute, reminderTarget, type ReminderTarget } from './navigation';

export function NotificationNavigation() {
  const navigation = useRootNavigationState();
  const { origin } = useConnection();
  const [pending, setPending] = useState<{ receipt: string; target: ReminderTarget }>();
  const handled = useRef(new Set<string>());

  useEffect(() => {
    const receive = (response: NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return;
      const target = reminderTarget(response.notification.request.content.data);
      const receipt = response.notification.request.identifier;
      if (target && !handled.current.has(receipt)) setPending({ receipt, target });
    };
    const listener = addNotificationResponseReceivedListener(receive);
    receive(getLastNotificationResponse());
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!pending || !navigation?.key || !origin || handled.current.has(pending.receipt)) return;
    handled.current.add(pending.receipt);
    const destination = reminderRoute(pending.target, origin);
    if (destination) router.navigate(destination);
    // Clear only the response we just handled, not a newer notification or another Expo app's.
    const last = getLastNotificationResponse();
    if (last?.notification.request.identifier === pending.receipt) clearLastNotificationResponse();
  }, [navigation?.key, origin, pending]);

  return null;
}

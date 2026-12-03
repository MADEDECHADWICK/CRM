import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { tokens } from "@crm/core";
import {
  AppHeader,
  Button,
  Card,
  EmptyState,
  Icon,
  IconSet,
  Screen,
} from "@crm/ui";

import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../api";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
  status: string;
  readAt?: string | null;
  emailSentAt?: string | null;
  createdAt: string;
};

type NotificationResponse = {
  items: NotificationRow[];
  unreadCount: number;
};

type Props = {
  onNavigate?: (screen: "PROSPECTS" | "FOLLOWUPS" | "PIPELINE" | "GOVERNANCE") => void;
};

function targetScreen(row: NotificationRow): "PROSPECTS" | "FOLLOWUPS" | "PIPELINE" | "GOVERNANCE" | null {
  if (row.entityType === "Organization") return "PROSPECTS";
  if (row.entityType === "Followup") return "FOLLOWUPS";
  if (row.entityType === "Proposal") return "GOVERNANCE";
  if (row.entityType === "Opportunity") return "PIPELINE";
  return null;
}

export function NotificationsScreen({ onNavigate }: Props) {
  const { token } = useAuth();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const data = await apiFetch<NotificationResponse>("/notifications?limit=100", token);
      setItems(data.items);
      setUnreadCount(data.unreadCount);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function open(row: NotificationRow) {
    if (!token) return;
    if (!row.readAt) {
      setItems((current) => current.map((item) => item.id === row.id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - 1));
      void apiFetch(`/notifications/${row.id}/read`, token, { method: "PATCH", body: JSON.stringify({}) })
        .then(load)
        .catch(() => load());
    }
    const screen = targetScreen(row);
    if (screen) onNavigate?.(screen);
  }

  async function markAllRead() {
    if (!token) return;
    await apiFetch("/notifications/read-all", token, { method: "PATCH", body: JSON.stringify({}) });
    await load();
  }

  if (loading) {
    return <Screen><View style={styles.center}><ActivityIndicator color={tokens.color.brand} /></View></Screen>;
  }

  return (
    <Screen>
      <AppHeader
        icon={IconSet.Bell}
        title="Notifications"
        subtitle={unreadCount ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}` : "You are up to date"}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={tokens.color.brand} />}
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {unreadCount > 0 ? (
          <View style={styles.actions}>
            <Button title="Mark all read" size="sm" variant="secondary" onPress={markAllRead} />
          </View>
        ) : null}
        {items.length === 0 ? (
          <EmptyState icon={IconSet.Bell} title="No notifications yet" subtitle="Assignments, reminders and proposal returns will appear here." />
        ) : items.map((row) => (
          <Pressable key={row.id} onPress={() => void open(row)} style={({ pressed }) => pressed && styles.pressed}>
            <Card style={[styles.card, !row.readAt && styles.unreadCard]}>
              <View style={styles.row}>
                <View style={[styles.dot, row.readAt ? styles.dotRead : styles.dotUnread]} />
                <View style={styles.flex}>
                  <Text style={styles.title}>{row.title}</Text>
                  <Text style={styles.body}>{row.body}</Text>
                  <Text style={styles.meta}>
                    {new Date(row.createdAt).toLocaleString()} · {row.emailSentAt ? "emailed" : "email pending"}
                  </Text>
                </View>
                <Icon name={IconSet.ChevronRight} size={16} color={tokens.color.inkFaint} />
              </View>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10, paddingBottom: 36 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", justifyContent: "flex-end" },
  card: { padding: 14 },
  unreadCard: { borderColor: tokens.color.brand, backgroundColor: tokens.color.brandSoft },
  row: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  flex: { flex: 1 },
  dot: { width: 9, height: 9, borderRadius: 999, marginTop: 5 },
  dotUnread: { backgroundColor: tokens.color.brand },
  dotRead: { backgroundColor: tokens.color.borderStrong },
  title: { fontSize: 14, fontWeight: "800", color: tokens.color.ink },
  body: { marginTop: 5, fontSize: 13, lineHeight: 19, color: tokens.color.inkMuted },
  meta: { marginTop: 8, fontSize: 11, color: tokens.color.inkFaint },
  error: { color: tokens.color.danger, fontSize: 13 },
  pressed: { opacity: 0.75 },
});

import { useCallback, useEffect, useMemo, useState } from "react";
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
  type IconName,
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

type NotificationVisual = {
  icon: IconName;
  color: string;
  background: string;
};

function notificationVisual(type: string): NotificationVisual {
  if (type.startsWith("PROSPECT")) {
    return { icon: IconSet.People, color: tokens.color.info, background: tokens.color.infoSoft };
  }
  if (type.startsWith("FOLLOWUP")) {
    return { icon: IconSet.Calendar, color: tokens.color.warning, background: tokens.color.warningSoft };
  }
  if (type.includes("RETURNED")) {
    return { icon: IconSet.Warning, color: tokens.color.danger, background: tokens.color.dangerSoft };
  }
  if (type.includes("PARTNER")) {
    return { icon: IconSet.Person, color: tokens.color.brand, background: tokens.color.brandSoft };
  }
  if (type.startsWith("PROPOSAL")) {
    return { icon: IconSet.Doc, color: tokens.color.accentStrong, background: tokens.color.accentSoft };
  }
  return { icon: IconSet.Bell, color: tokens.color.brand, background: tokens.color.brandSoft };
}

function relativeTime(value: string) {
  const date = new Date(value);
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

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

  const unread = useMemo(() => items.filter((row) => !row.readAt), [items]);
  const read = useMemo(() => items.filter((row) => row.readAt), [items]);

  if (loading) {
    return <Screen><View style={styles.center}><ActivityIndicator color={tokens.color.brand} /></View></Screen>;
  }

  const renderRow = (row: NotificationRow) => {
    const visual = notificationVisual(row.type);
    return (
      <Pressable key={row.id} onPress={() => void open(row)} style={({ pressed }) => pressed && styles.pressed}>
        <Card style={[styles.card, !row.readAt && styles.unreadCard]}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: visual.background }]}>
              <Icon name={visual.icon} size={20} color={visual.color} />
            </View>

            <View style={styles.flex}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={2}>{row.title}</Text>
                {!row.readAt ? <View style={styles.newBadge}><Text style={styles.newText}>NEW</Text></View> : null}
              </View>
              <Text style={styles.body} numberOfLines={3}>{row.body}</Text>
              <View style={styles.footer}>
                <Text style={styles.meta}>{relativeTime(row.createdAt)}</Text>
                <View style={styles.metaDot} />
                <Text style={styles.meta}>{row.emailSentAt ? "Email sent" : "In app"}</Text>
              </View>
            </View>

            <View style={styles.chevron}>
              <Icon name={IconSet.ChevronRight} size={16} color={tokens.color.inkFaint} />
            </View>
          </View>
        </Card>
      </Pressable>
    );
  };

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

        <View style={styles.toolbar}>
          <View style={styles.summary}>
            <View style={styles.summaryDot} />
            <Text style={styles.summaryText}>
              {unreadCount ? `${unreadCount} awaiting your attention` : "No unread notifications"}
            </Text>
          </View>
          {unreadCount > 0 ? (
            <Button title="Mark all read" size="sm" variant="secondary" onPress={markAllRead} />
          ) : null}
        </View>

        {items.length === 0 ? (
          <EmptyState icon={IconSet.Bell} title="No notifications yet" subtitle="Assignments, reminders and proposal returns will appear here." />
        ) : (
          <>
            {unread.length ? (
              <>
                <Text style={styles.sectionTitle}>Unread</Text>
                {unread.map(renderRow)}
              </>
            ) : null}
            {read.length ? (
              <>
                <Text style={styles.sectionTitle}>Earlier</Text>
                {read.map(renderRow)}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 16 },
  summary: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  summaryDot: { width: 8, height: 8, borderRadius: 999, backgroundColor: tokens.color.accent },
  summaryText: { fontSize: 13, fontWeight: "600", color: tokens.color.inkMuted },
  sectionTitle: { marginTop: 4, marginBottom: 10, fontSize: 11, fontWeight: "800", letterSpacing: 0.9, color: tokens.color.inkFaint, textTransform: "uppercase" },
  card: { padding: 14, marginBottom: 10, borderRadius: 14, shadowOpacity: 0.03 },
  unreadCard: { borderColor: tokens.color.borderStrong, borderLeftWidth: 4, borderLeftColor: tokens.color.accent, backgroundColor: tokens.color.surface },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1, fontSize: 14, fontWeight: "800", color: tokens.color.ink, lineHeight: 19 },
  newBadge: { backgroundColor: tokens.color.accentSoft, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, marginTop: 1 },
  newText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.6, color: tokens.color.accentStrong },
  body: { marginTop: 5, fontSize: 13, lineHeight: 19, color: tokens.color.inkMuted },
  footer: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 9 },
  meta: { fontSize: 11, fontWeight: "500", color: tokens.color.inkFaint },
  metaDot: { width: 3, height: 3, borderRadius: 999, backgroundColor: tokens.color.borderStrong },
  chevron: { width: 28, height: 28, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: tokens.color.surfacePressed, marginTop: 6 },
  error: { color: tokens.color.danger, fontSize: 13, marginBottom: 10 },
  pressed: { opacity: 0.78 },
});

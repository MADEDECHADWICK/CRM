import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { tokens } from "@crm/core";
import { Button, Card, Icon, IconSet, Screen, TextField } from "@crm/ui";

import { useAuth } from "../auth/AuthContext";
import { Alert } from "../lib/dialogs";

type Props = {
  token: string;
  onCancel?: () => void;
  onAccepted?: () => void;
};

export function AcceptInviteScreen({ token, onCancel, onAccepted }: Props) {
  const { acceptInvite } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (password.length < 8) {
      Alert.alert("Password too short", "Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      Alert.alert("Passwords do not match", "Enter the same password twice.");
      return;
    }
    try {
      setBusy(true);
      await acceptInvite(token, password);
      onAccepted?.();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.history.replaceState({}, "", window.location.pathname);
      }
    } catch (error) {
      Alert.alert(
        "Unable to accept invite",
        error instanceof Error ? error.message : "The invite link may have expired."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.center}>
        <Card style={styles.card}>
          <View style={styles.mark}>
            <Icon name={IconSet.Check} size={22} color={tokens.color.onBrand} />
          </View>
          <Text style={styles.title}>Set your password</Text>
          <Text style={styles.subtitle}>
            Choose a password for your Ronalds Africa CRM account. After this you can sign in independently.
          </Text>

          <TextField
            label="New password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            secureTextEntry={!visible}
            autoCapitalize="none"
          />
          <TextField
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="Repeat the password"
            secureTextEntry={!visible}
            autoCapitalize="none"
          />

          <Pressable onPress={() => setVisible((value) => !value)} style={styles.eye}>
            <Icon name={visible ? IconSet.EyeOff : IconSet.Eye} size={18} color={tokens.color.inkMuted} />
            <Text style={styles.eyeText}>{visible ? "Hide passwords" : "Show passwords"}</Text>
          </Pressable>

          <Button title="Set password and continue" onPress={submit} loading={busy} icon={IconSet.Check} />
          {onCancel ? (
            <Pressable onPress={onCancel} style={styles.cancel}>
              <Text style={styles.cancelText}>Back to sign in</Text>
            </Pressable>
          ) : null}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  card: { width: "100%", maxWidth: 460, padding: 24 },
  mark: {
    width: 46, height: 46, borderRadius: 14, backgroundColor: tokens.color.brand,
    alignItems: "center", justifyContent: "center", marginBottom: 16,
  },
  title: { fontSize: 24, fontWeight: "800", color: tokens.color.ink },
  subtitle: { marginTop: 8, marginBottom: 18, fontSize: 14, lineHeight: 21, color: tokens.color.inkMuted },
  eye: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 14 },
  eyeText: { fontSize: 12, fontWeight: "600", color: tokens.color.inkMuted },
  cancel: { alignItems: "center", marginTop: 14 },
  cancelText: { fontSize: 13, fontWeight: "700", color: tokens.color.brand },
});

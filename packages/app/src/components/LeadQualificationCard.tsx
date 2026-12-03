import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import {
  LEAD_QUALIFICATION_GROUPS,
  LEAD_QUALIFICATION_ITEMS,
  canReviewLeadQualification,
  leadQualificationIsComplete,
  tokens,
  type OpportunityDetail,
} from "@crm/core";
import { Button, Card, Icon, IconSet, TextField } from "@crm/ui";

import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../api";
import { Alert } from "../lib/dialogs";

type Props = {
  token: string | null;
  opportunity: OpportunityDetail;
  onSaved: () => void;
};

const STATUS_STYLE = {
  PENDING: { label: "Waiting for BD review", color: tokens.color.warning, bg: tokens.color.warningSoft },
  GO: { label: "BD approved for Proposal", color: tokens.color.success, bg: tokens.color.successSoft },
  NO_GO: { label: "BD did not approve Proposal", color: tokens.color.danger, bg: tokens.color.dangerSoft },
} as const;

export function LeadQualificationCard({ token, opportunity, onSaved }: Props) {
  const { user } = useAuth();
  const status = opportunity.bdQualificationStatus ?? "PENDING";
  const canReview = !!user && canReviewLeadQualification(user.role, user.isAdmin);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState(opportunity.bdQualificationNotes ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const stored = opportunity.bdQualificationChecklist ?? {};
    setAnswers(Object.fromEntries(LEAD_QUALIFICATION_ITEMS.map((item) => [item.key, stored[item.key] === true])));
    setNotes(opportunity.bdQualificationNotes ?? "");
  }, [opportunity.id, opportunity.bdQualificationStatus, opportunity.bdQualificationChecklist, opportunity.bdQualificationNotes]);

  async function submit(decision: "GO" | "NO_GO") {
    if (!token) return;
    if (decision === "GO" && !leadQualificationIsComplete(answers)) {
      Alert.alert("Checklist incomplete", "A GO decision requires every qualification check to be marked YES.");
      return;
    }
    if (decision === "NO_GO" && !notes.trim()) {
      Alert.alert("Reason required", "Record why the lead is not being cleared for Proposal.");
      return;
    }
    try {
      setBusy(true);
      await apiFetch(`/opportunities/${opportunity.id}/bd-qualification`, token, {
        method: "PATCH",
        body: JSON.stringify({ checklist: answers, decision, notes: notes.trim() || undefined }),
      });
      onSaved();
    } catch (error) {
      Alert.alert("Unable to save qualification", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const style = STATUS_STYLE[status];

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>BD LEAD QUALIFICATION</Text>
          <Text style={styles.title}>Three key questions</Text>
          <Text style={styles.subtitle}>
            BD must clear eligibility, team capacity and any closable gaps before this lead moves to Proposal.
          </Text>
        </View>
        <View style={[styles.status, { backgroundColor: style.bg }]}>
          <View style={[styles.statusDot, { backgroundColor: style.color }]} />
          <Text style={[styles.statusText, { color: style.color }]}>{style.label}</Text>
        </View>
      </View>

      {LEAD_QUALIFICATION_GROUPS.map((group) => (
        <View key={group.key} style={styles.group}>
          <Text style={styles.groupTitle}>{group.title}</Text>
          <Text style={styles.groupDescription}>{group.description}</Text>
          {group.items.map((item) => {
            const checked = answers[item.key] === true;
            return (
              <Pressable
                key={item.key}
                disabled={!canReview || busy}
                onPress={() => setAnswers((current) => ({ ...current, [item.key]: !current[item.key] }))}
                style={[styles.checkRow, !canReview && styles.readOnly]}
              >
                <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                  {checked ? <Icon name={IconSet.Check} size={13} color="#ffffff" /> : null}
                </View>
                <Text style={styles.checkLabel}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}

      {canReview ? (
        <>
          <TextField
            label="BD feedback / NO-GO reason"
            value={notes}
            onChangeText={setNotes}
            placeholder="What should the Partner know before continuing?"
            multiline
          />
          <View style={styles.actions}>
            <Button title="Authorize Proposal" size="sm" onPress={() => void submit("GO")} loading={busy} icon={IconSet.Check} />
            <Button title="Do not proceed" size="sm" variant="danger" onPress={() => void submit("NO_GO")} loading={busy} icon={IconSet.Close} />
          </View>
        </>
      ) : status === "PENDING" ? (
        <Text style={styles.waiting}>Waiting for BD to complete this checklist. The Partner can continue once BD approves.</Text>
      ) : null}

      {opportunity.bdQualificationNotes ? (
        <View style={styles.feedback}>
          <Text style={styles.feedbackLabel}>BD feedback</Text>
          <Text style={styles.feedbackText}>{opportunity.bdQualificationNotes}</Text>
        </View>
      ) : null}
      {opportunity.bdQualificationReviewedAt ? (
        <Text style={styles.reviewMeta}>
          Reviewed {new Date(opportunity.bdQualificationReviewedAt).toLocaleString()} by {opportunity.bdQualificationReviewedBy?.name ?? "BD"}
        </Text>
      ) : null}
      {busy ? <ActivityIndicator color={tokens.color.brand} style={styles.busy} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  header: { flexDirection: "row", justifyContent: "space-between", gap: 12, alignItems: "flex-start" },
  headerText: { flex: 1 },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 1, color: tokens.color.brand },
  title: { marginTop: 4, fontSize: 18, fontWeight: "800", color: tokens.color.ink },
  subtitle: { marginTop: 4, fontSize: 13, lineHeight: 19, color: tokens.color.inkMuted },
  status: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  statusDot: { width: 7, height: 7, borderRadius: 999 },
  statusText: { fontSize: 10, fontWeight: "800" },
  group: { marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: tokens.color.border },
  groupTitle: { fontSize: 13, fontWeight: "800", color: tokens.color.ink },
  groupDescription: { marginTop: 2, marginBottom: 8, fontSize: 12, color: tokens.color.inkMuted },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 7 },
  readOnly: { opacity: 0.78 },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: tokens.color.borderStrong, alignItems: "center", justifyContent: "center", marginTop: 1 },
  checkboxChecked: { backgroundColor: tokens.color.success, borderColor: tokens.color.success },
  checkLabel: { flex: 1, fontSize: 13, lineHeight: 19, color: tokens.color.inkMuted },
  actions: { flexDirection: "row", gap: 10, flexWrap: "wrap", marginTop: 4 },
  waiting: { marginTop: 14, fontSize: 13, color: tokens.color.warning },
  feedback: { marginTop: 16, padding: 12, borderRadius: 10, backgroundColor: tokens.color.surfaceMuted },
  feedbackLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, color: tokens.color.inkFaint, textTransform: "uppercase" },
  feedbackText: { marginTop: 5, fontSize: 13, lineHeight: 19, color: tokens.color.inkMuted },
  reviewMeta: { marginTop: 10, fontSize: 11, color: tokens.color.inkFaint },
  busy: { marginTop: 12 },
});

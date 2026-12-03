import { MemberEditSheet } from "../components/MemberEditSheet";
import { DepartmentPerformancePanel } from "../components/DepartmentPerformancePanel";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

import {
  formatAmount,
  type BreakdownRow,
  type DepartmentDetail,
  type ReportPeriod,
  type ReportingBreakdown,
  type Role,
  type UserLite,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  tokens,
} from "@crm/core";

import {
  AppHeader,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconSet,
  Screen,
  Section,
  Segmented,
  TextField,
} from "@crm/ui";

import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../api";
import { Alert } from "../lib/dialogs";

const ROLE_LABELS: Record<Role, string> = {
  MARKETING_BD: "Marketing & BD",
  PROPOSAL_COORDINATOR: "BD team member",
  TECHNICAL_REVIEWER: "Technical reviewer",
  COUNTRY_LEAD: "Country lead",
  IT_ADMIN: "IT administrator",
  PARTNER: "Partner",
  MANAGER: "Manager",
};

const STAFF_PERIODS = REPORT_PERIODS.filter((period) => period !== "custom");

type DimKey = "members" | "departments";

const DIM_FOR_API: Record<DimKey, "owner" | "department"> = {
  members: "owner",
  departments: "department",
};

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part.charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function fmtRange(breakdown: ReportingBreakdown | null): string | null {
  if (!breakdown?.periodFrom || !breakdown?.periodTo) return null;

  const from = new Date(breakdown.periodFrom);
  const to = new Date(breakdown.periodTo);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return null;
  }

  const monthDay = { day: "numeric" as const, month: "short" as const };
  const full = {
    day: "numeric" as const,
    month: "short" as const,
    year: "numeric" as const,
  };

  return `${from.toLocaleDateString("en-KE", monthDay)} – ${to.toLocaleDateString(
    "en-KE",
    full
  )}`;
}

export function TeamScreen() {
  const { token } = useAuth();

  const [period, setPeriod] = useState<ReportPeriod>("all");
  const [dimKey, setDimKey] = useState<DimKey>("members");
  const [breakdown, setBreakdown] = useState<ReportingBreakdown | null>(null);
  const [staff, setStaff] = useState<UserLite[]>([]);
  const [departments, setDepartments] = useState<DepartmentDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [showDeptForm, setShowDeptForm] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;

    const dimension = DIM_FOR_API[dimKey];

    try {
      setError(null);
      const [breakdownData, userData, departmentData] = await Promise.all([
        apiFetch<ReportingBreakdown>(
          `/reporting/breakdown?dimension=${dimension}&period=${period}`,
          token
        ),
        apiFetch<UserLite[]>("/users", token),
        apiFetch<DepartmentDetail[]>("/departments", token),
      ]);

      setBreakdown(breakdownData);
      // Keep every member visible. Assignment pickers narrow this list to
      // owner-eligible roles where the API actually requires an owner.
      setStaff(userData);
      setDepartments(departmentData);
    } catch (err) {
      console.error("Team loading error:", err);
      setError(err instanceof Error ? err.message : "Unable to load team view");
    } finally {
      setLoading(false);
    }
  }, [token, dimKey, period]);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    try {
      setRefreshing(true);
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  function switchLoad(key: DimKey) {
    setLoading(true);
    setDimKey(key);
  }

  const reloadAfterChange = useCallback(async () => {
    await load();
  }, [load]);

  const rows = useMemo(() => breakdown?.rows ?? [], [breakdown]);
  const rangeText = fmtRange(breakdown);
  const periodCaption =
    period === "all"
      ? "Every recorded deal, grouped by stage."
      : `Deals that entered their current stage ${REPORT_PERIOD_LABELS[
          period
        ].toLowerCase()}.`;

  return (
    <Screen scroll={false}>
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={tokens.color.brand}
          />
        }
      >
        <AppHeader
          icon={IconSet.Building}
          title="Team"
          subtitle="Members, departments and firm-wide performance"
        />

        <Segmented
          value={period}
          onChange={(key) => {
            setLoading(true);
            setPeriod(key);
          }}
          options={STAFF_PERIODS.map((key) => ({
            key,
            label: REPORT_PERIOD_LABELS[key],
          }))}
        />

        <View style={styles.modeWrap}>
          <Segmented<DimKey>
            value={dimKey}
            onChange={switchLoad}
            options={[
              { key: "members", label: "Members" },
              { key: "departments", label: "Departments" },
            ]}
          />
        </View>

        {breakdown && rangeText ? (
          <Text style={styles.rangeCaption}>
            {rangeText} · {periodCaption}
          </Text>
        ) : breakdown ? (
          <Text style={styles.rangeCaption}>{periodCaption}</Text>
        ) : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={tokens.color.brand} />
            <Text style={styles.loadingText}>Building the scoreboard…</Text>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <EmptyState
              icon={IconSet.Warning}
              title="Unable to load team view"
              subtitle={error}
            />
          </View>
        ) : (
          <>
            {breakdown ? (
              <TeamTotals breakdown={breakdown} />
            ) : null}

            {dimKey === "members" ? (
              <>
                <Section
                  title="Members"
                  action={
                    <Pressable
                      onPress={() => {
                        setShowMemberForm((open) => !open);
                        setShowDeptForm(false);
                      }}
                      hitSlop={8}
                    >
                      <Text style={styles.actionText}>
                        {showMemberForm ? "Close" : "+ Add member"}
                      </Text>
                    </Pressable>
                  }
                />

                {showMemberForm ? (
                  <AddMemberCard
                    departments={departments}
                    onSaved={() => {
                      setShowMemberForm(false);
                      reloadAfterChange();
                    }}
                  />
                ) : null}

                {rows.length === 0 ? (
                  <EmptyState
                    icon={IconSet.People}
                    title="No members yet"
                    subtitle="Add BD team members, Partners, team leads and IT administrators."
                  />
                ) : (
                  rows.map((row) => {
                    const user =
                      staff.find((member) => member.id === row.id) ?? null;
                    const headsName = user?.headedDepartments?.map(d => d.name).join(", ") || null;
                    return (
                      <MemberCard
                        key={row.id}
                        member={user}
                        period={period}
                        name={row.name}
                        subtitle={user ? ROLE_LABELS[user.role] : null}
                        departmentName={
                          row.subtitle ?? user?.department?.name ?? null
                        }
                        headsDepartmentName={headsName}
                        assignedProspectCount={user?.assignedProspectCount ?? 0}
                        departments={departments}
                        row={row}
                        onChanged={reloadAfterChange}
                      />
                    );
                  })
                )}
              </>
            ) : (
              <>
                <Section
                  title="Departments"
                  action={
                    <Pressable
                      onPress={() => {
                        setShowDeptForm((open) => !open);
                        setShowMemberForm(false);
                      }}
                      hitSlop={8}
                    >
                      <Text style={styles.actionText}>
                        {showDeptForm ? "Close" : "+ New department"}
                      </Text>
                    </Pressable>
                  }
                />

                {showDeptForm ? (
                  <AddDepartmentCard
                    onSaved={() => {
                      setShowDeptForm(false);
                      reloadAfterChange();
                    }}
                  />
                ) : null}

                {departments.length === 0 ? (
                  <EmptyState
                    icon={IconSet.Building}
                    title="No departments yet"
                    subtitle="Create departments for each service line."
                  />
                ) : (
                  <>
                    {/* Driven by `departments`, not by the reporting rows.

                        The breakdown only contains departments that have
                        recorded activity, so listing from `rows` meant a newly
                        created department had no card at all — and that card is
                        the only place to appoint its head. A department with no
                        deals is exactly the one that most needs setting up, so
                        it must not be the one that is missing. */}
                    {departments.map((department) => {
                      const row =
                        rows.find((entry) => entry.id === department.id) ??
                        undefined;
                      return (
                        <DepartmentCard
                          key={department.id}
                          department={department}
                          members={staff}
                          row={row}
                          onChanged={reloadAfterChange}
                        />
                      );
                    })}
                  </>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

type StageStatProps = {
  label: string;
  count: number;
  value: number;
  color: string;
  soft: string;
};

function StageStat({ label, count, value, color, soft }: StageStatProps) {
  return (
    <View style={[styles.statItem, { backgroundColor: soft }]}>
      <Text style={[styles.statLabel, { color }]}>{label}</Text>
      <Text style={styles.statCount}>{count}</Text>
      <Text style={styles.statValue}>{formatAmount(value)}</Text>
    </View>
  );
}

function TeamTotals({ breakdown }: { breakdown: ReportingBreakdown }) {
  const { totals } = breakdown;

  return (
    <>
      <Section title="Firm totals" />

      <View style={styles.metricRow}>
        <View style={styles.metricItem}>
          <StageStat
            label="Won"
            count={totals.wonCount}
            value={totals.wonValue}
            color={tokens.color.success}
            soft={tokens.color.successSoft}
          />
        </View>
        <View style={styles.metricItem}>
          <StageStat
            // Count must match the value shown next to it, and that value
            // covers proposals *and* ones awaiting feedback — so count both.
            label="Active prop."
            count={
              totals.counts.PROPOSAL + totals.counts.AWAITING_FEEDBACK
            }
            value={totals.activeProposalValue}
            color={tokens.color.warning}
            soft={tokens.color.warningSoft}
          />
        </View>
        <View style={styles.metricItem}>
          <StageStat
            label="Lost"
            count={totals.lostCount}
            value={totals.lostValue}
            color={tokens.color.danger}
            soft={tokens.color.dangerSoft}
          />
        </View>
      </View>
    </>
  );
}

type BreakdownCardProps = {
  row: NonNullable<ReportingBreakdown["rows"][number]>;
};

function BreakdownBody({ row }: BreakdownCardProps) {
  return (
    <View style={styles.pipelineRow}>
      <View style={styles.pipelineStat}>
        <Text style={styles.pipelineStatLabel}>Leads</Text>
        <Text style={styles.pipelineStatCount}>{row.counts.LEAD}</Text>
      </View>

      <View style={styles.pipelineStat}>
        <Text style={styles.pipelineStatLabel}>Proposals</Text>
        <Text style={styles.pipelineStatCount}>{row.counts.PROPOSAL}</Text>
      </View>

      <View style={styles.pipelineStat}>
        <Text style={styles.pipelineStatLabel}>Awaiting</Text>
        <Text style={styles.pipelineStatCount}>
          {row.counts.AWAITING_FEEDBACK}
        </Text>
      </View>

      <View style={styles.pipelineStat}>
        <Text style={styles.pipelineStatLabel}>Deferred</Text>
        <Text style={styles.pipelineStatCount}>{row.counts.DEFERRED}</Text>
      </View>

      <View style={styles.pipelineStat}>
        <Text style={styles.pipelineStatLabel}>Clients</Text>
        <Text style={styles.pipelineStatCount}>{row.wonCount}</Text>
      </View>
    </View>
  );
}

type MemberCardProps = {
  member: UserLite | null;
  period: ReportPeriod;
  assignedProspectCount: number;
  name: string;
  subtitle: string | null;
  departmentName: string | null;
  /** Set when this member runs a department, as opposed to joining one. */
  headsDepartmentName: string | null;
  departments: DepartmentDetail[];
  row: NonNullable<ReportingBreakdown["rows"][number]>;
  onChanged: () => void;
};

function MemberCard({
  member,
  period,
  assignedProspectCount,
  name,
  subtitle,
  departmentName,
  headsDepartmentName,
  departments,
  row,
  onChanged,
}: MemberCardProps) {
  const { token } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [inviting, setInviting] = useState(false);

  const roleLine = subtitle ?? "Staff member";
  const deptLine = departmentName ?? "No department";

  async function sendInvite() {
    if (!token || !member) return;
    try {
      setInviting(true);
      const result = await apiFetch<{ email: string; expiresAt: string }>(`/users/${member.id}/invite`, token, {
        method: "POST",
        body: JSON.stringify({}),
      });
      Alert.alert("Invite sent", `A password invite was sent to ${result.email}. It expires in 5 days.`);
    } catch (error) {
      Alert.alert("Unable to send invite", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setInviting(false);
    }
  }

  async function reassign(departmentId: string | null) {
    if (!token) return;

    try {
      setBusy(true);
      await apiFetch(`/users/${row.id}`, token, {
        method: "PATCH",
        body: JSON.stringify({ departmentId }),
      });
      onChanged();
    } catch (error) {
      Alert.alert(
        "Unable to move member",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.memberCard}>
      {editing && member && <MemberEditSheet member={member} departments={departments} onClose={() => setEditing(false)} onSaved={onChanged} />}
      <Pressable
        onPress={() => setExpanded((open) => !open)}
        style={styles.memberHeader}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(name)}</Text>
        </View>

        <View style={styles.memberTextCol}>
          <Text style={styles.memberName} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.memberMeta} numberOfLines={1}>
            {roleLine} · {deptLine}
          </Text>
          <Text style={styles.headBadge}>Assigned prospects: {assignedProspectCount}</Text>
          {row.proposalAssignedCount !== undefined ? (
            <Text style={styles.headBadge}>
              Proposals: {row.proposalAssignedCount} assigned · {row.proposalSubmittedCount ?? 0} submitted · {row.proposalApprovedCount ?? 0} approved
            </Text>
          ) : null}
          {member?.isAdmin ? (
            <Text style={styles.adminBadge}>Administrator</Text>
          ) : null}
          {headsDepartmentName ? (
            <Text style={styles.headBadge}>
              Head of {headsDepartmentName}
            </Text>
          ) : null}
        </View>

        <Icon
          name={expanded ? IconSet.ChevronUp : IconSet.ChevronDown}
          size={16}
          color={tokens.color.inkFaint}
        />
      </Pressable>

      {member && (
        <View style={styles.memberActions}>
          <Pressable onPress={() => setEditing(true)} accessibilityRole="button">
            <Text style={styles.actionText}>Edit member</Text>
          </Pressable>
          <Pressable onPress={() => void sendInvite()} accessibilityRole="button" disabled={inviting}>
            <Text style={styles.actionText}>{inviting ? "Sending invite..." : "Send invite"}</Text>
          </Pressable>
        </View>
      )}
      <BreakdownBody row={row} />

      <View style={styles.valueRow}>
        <Text style={styles.valueText}>
          Won {formatAmount(row.wonValue)}
        </Text>
        <Text style={styles.valueText}>
          Lost {formatAmount(row.lostValue)}
        </Text>
        <Text style={styles.valueText}>
          Active prop. {formatAmount(row.activeProposalValue)}
        </Text>
      </View>

      {expanded ? (
        <View style={styles.expandArea}>
          {!!member?.headedDepartments?.length && <DepartmentPerformancePanel key={`${member.id}:${member.departmentId}:${member.headedDepartments.map(d => d.id).join(",")}`} memberId={member.id} query={`?period=${period}`} money={formatAmount} />}
          <Text style={styles.expandLabel}>Move to department</Text>
          <View style={styles.chipWrap}>
            <Chip
              label="Unassigned"
              selected={!departmentName || departmentName === "No department"}
              onPress={() => {
                if (!busy) reassign(null);
              }}
            />

            {departments.map((dept) => (
              <Chip
                key={dept.id}
                label={dept.name}
                selected={departmentName === dept.name}
                onPress={() => {
                  if (!busy) reassign(dept.id);
                }}
              />
            ))}
          </View>
          {busy ? (
            <ActivityIndicator
              color={tokens.color.brand}
              style={styles.busy}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

type DepartmentCardProps = {
  department: DepartmentDetail;
  members: UserLite[];
  /**
   * The department's reporting row, absent when it has recorded no activity.
   * Optional rather than defaulted to zeros because a fabricated row of zeros
   * and a genuinely inactive department look identical on screen, and only one
   * of them is true.
   */
  row: BreakdownRow | undefined;
  onChanged: () => void;
};

function DepartmentCard({
  department,
  members,
  row,
  onChanged,
}: DepartmentCardProps) {
  const { token } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);

  const headId = department.headId ?? null;
  const headName = department.head?.name ?? null;

  const candidates = members.filter(member => member.role === "PARTNER" || member.departmentId === department.id);

  async function appoint(nextHeadId: string | null) {
    if (!token || nextHeadId === headId) return;

    try {
      setBusy(true);
      await apiFetch(`/departments/${department.id}/head`, token, {
        method: "PATCH",
        body: JSON.stringify({ headId: nextHeadId }),
      });
      onChanged();
    } catch (error) {
      Alert.alert(
        "Unable to change head",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  const memberLabel = `${department.memberCount} ${
    department.memberCount === 1 ? "member" : "members"
  }`;

  return (
    <Card style={styles.memberCard}>
      <Pressable
        onPress={() => setExpanded((open) => !open)}
        style={styles.memberHeader}
      >
        <View style={[styles.avatar, styles.deptAvatar]}>
          <Icon name={IconSet.Building} size={20} color={tokens.color.brand} />
        </View>

        <View style={styles.memberTextCol}>
          <Text style={styles.memberName} numberOfLines={1}>
            {department.name}
          </Text>
          {/* Naming the head on the collapsed card is the point of the whole
              model: "who runs this?" should be answerable without expanding
              anything, and a department with nobody appointed should say so
              plainly rather than just omitting it. */}
          <Text style={styles.memberMeta} numberOfLines={1}>
            {headName
              ? `${memberLabel} · Headed by ${headName}`
              : `${memberLabel} · No head`}
          </Text>
        </View>

        <Icon
          name={expanded ? IconSet.ChevronUp : IconSet.ChevronDown}
          size={16}
          color={tokens.color.inkFaint}
        />
      </Pressable>

      {row ? <BreakdownBody row={row} /> : null}

      {expanded ? (
        <View style={styles.expandArea}>
          <Text style={styles.expandLabel}>Department head</Text>
          <Text style={styles.memberMeta}>
            The head owns every new deal raised here by default, so Marketing
            does not have to pick an owner each time. Naming somebody else is
            still allowed, with a reason.
          </Text>

          <View style={styles.chipWrap}>
            <Chip
              label="No head"
              selected={headId === null}
              disabled={busy}
              onPress={() => appoint(null)}
            />

            {candidates.map((member) => (
              <Chip
                key={member.id}
                label={member.name}
                selected={headId === member.id}
                disabled={busy}
                onPress={() => appoint(member.id)}
              />
            ))}
          </View>

          {candidates.length === 0 ? (
            <Text style={styles.emptyHint}>
              Add a Partner, or a Manager whose primary department is this one.
            </Text>
          ) : null}

          {busy ? (
            <ActivityIndicator
              color={tokens.color.brand}
              style={styles.busy}
            />
          ) : null}

          {row ? (
            <>
              <Text style={styles.expandLabel}>Snapshot</Text>
              <Text style={styles.memberMeta}>
                Clients won {row.wonCount} · Won {formatAmount(row.wonValue)} ·
                Active proposals {formatAmount(row.activeProposalValue)} · Lost{" "}
                {formatAmount(row.lostValue)}
              </Text>
            </>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

type AddMemberCardProps = {
  departments: DepartmentDetail[];
  onSaved: () => void;
};

function AddMemberCard({ departments, onSaved }: AddMemberCardProps) {
  const { token } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"PARTNER" | "MANAGER" | "PROPOSAL_COORDINATOR" | "IT_ADMIN">("PARTNER");
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [supervisorPartnerId, setSupervisorPartnerId] = useState<string | null>(null);
  const [partners, setPartners] = useState<UserLite[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiFetch<UserLite[]>("/users?role=PARTNER", token)
      .then(setPartners)
      .catch(() => setPartners([]));
  }, [token]);

  async function submit() {
    if (!token) return;

    if (!name.trim() || !email.trim()) {
      Alert.alert("Missing details", "Enter a name and email address.");
      return;
    }

    if (password.trim().length < 8) {
      Alert.alert(
        "Password required",
        "Set an initial password of at least 8 characters."
      );
      return;
    }

    if (role === "MANAGER" && !supervisorPartnerId) {
      Alert.alert("Partner required", "Choose the Partner this team lead reports to.");
      return;
    }

    try {
      setBusy(true);
      await apiFetch("/users", token, {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          role,
          isAdmin,
          password,
          ...(departmentId ? { departmentId } : {}),
          ...(role === "MANAGER" && supervisorPartnerId ? { supervisorPartnerId } : {}),
        }),
      });
      onSaved();
    } catch (error) {
      Alert.alert(
        "Unable to add member",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.formCard}>
      <TextField
        label="Full name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Grace Wanjiku"
        autoCapitalize="words"
      />

      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="name@firm.co.ke"
        autoCapitalize="none"
        keyboardType="email-address"
      />

      <TextField
        label="Initial password"
        value={password}
        onChangeText={setPassword}
        placeholder="At least 8 characters"
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={!showPassword}
        autoComplete="new-password"
        right={
          <Pressable
            onPress={() => setShowPassword((visible) => !visible)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? "Hide initial password" : "Show initial password"}
            hitSlop={8}
            style={{ padding: 8 }}
          >
            <Icon name={showPassword ? IconSet.EyeOff : IconSet.Eye} size={20} color={tokens.color.inkMuted} />
          </Pressable>
        }
      />
      <Text style={styles.formHint}>
        Set an initial password of at least 8 characters, then tell the new
        member which one you chose.
      </Text>

      <Text style={styles.fieldLabel}>Role</Text>
      <View style={styles.formSegmented}>
        <Segmented<"PROPOSAL_COORDINATOR" | "PARTNER" | "MANAGER" | "IT_ADMIN">
          value={role}
          onChange={setRole}
          options={[
            { key: "PROPOSAL_COORDINATOR", label: "BD team member" },
            { key: "PARTNER", label: "Partner" },
            { key: "MANAGER", label: "Team lead" },
            { key: "IT_ADMIN", label: "IT administrator" },
          ]}
        />
      </View>

      {role === "MANAGER" ? (
        <>
          <Text style={styles.fieldLabel}>Reports to Partner</Text>
          <View style={styles.chipWrap}>
            {partners.map((partner) => (
              <Chip
                key={partner.id}
                label={partner.name}
                selected={supervisorPartnerId === partner.id}
                onPress={() => setSupervisorPartnerId(partner.id)}
              />
            ))}
            {partners.length === 0 ? <Text style={styles.emptyHint}>Add a Partner first.</Text> : null}
          </View>
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Department (optional)</Text>
      <View style={styles.chipWrap}>
        {departments.map((dept) => (
          <Chip
            key={dept.id}
            label={dept.name}
            selected={departmentId === dept.id}
            onPress={() =>
              setDepartmentId((current) =>
                current === dept.id ? null : dept.id
              )
            }
          />
        ))}
        {departments.length === 0 ? (
          <Text style={styles.emptyHint}>
            Create a department first, or leave unassigned.
          </Text>
        ) : null}
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.formHintStrong}>Administrator access</Text>
          <Text style={styles.memberMeta}>Can add members, manage departments and grant administrator access.</Text>
        </View>
        <Switch
          value={isAdmin}
          onValueChange={setIsAdmin}
          trackColor={{ false: tokens.color.borderStrong, true: tokens.color.brand }}
          thumbColor={tokens.color.surface}
        />
      </View>

      <Button
        title="Add member"
        onPress={submit}
        loading={busy}
        icon={IconSet.Add}
      />
    </Card>
  );
}

type AddDepartmentCardProps = {
  onSaved: () => void;
};

function AddDepartmentCard({ onSaved }: AddDepartmentCardProps) {
  const { token } = useAuth();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!token) return;

    if (!name.trim()) {
      Alert.alert("Missing details", "Enter a department name.");
      return;
    }

    try {
      setBusy(true);
      await apiFetch("/departments", token, {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          ...(description.trim() ? { description: description.trim() } : {}),
        }),
      });
      onSaved();
    } catch (error) {
      Alert.alert(
        "Unable to create department",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.formCard}>
      <TextField
        label="Department name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Tax Advisory"
      />

      <TextField
        label="Description (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="What this service line covers"
      />

      <Button
        title="Create department"
        onPress={submit}
        loading={busy}
        icon={IconSet.Add}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingVertical: 40,
    alignItems: "center",
  },

  loadingText: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
    marginTop: 12,
  },

  modeWrap: {
    marginTop: 10,
  },

  rangeCaption: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
    marginTop: 8,
    marginBottom: 12,
  },

  memberActions: {
    flexDirection: "row",
    gap: 18,
    alignItems: "center",
    paddingVertical: 10,
  },
  actionText: {
    ...tokens.type.caption,
    fontWeight: "700",
    color: tokens.color.brand,
  },

  metricRow: {
    flexDirection: "row",
    marginHorizontal: -4,
    marginBottom: 4,
  },

  metricItem: {
    flex: 1,
    marginHorizontal: 4,
  },

  statItem: {
    borderRadius: 14,
    padding: 18,
    gap: 5,
  },

  statLabel: {
    ...tokens.type.micro,
    letterSpacing: 0,
    fontWeight: "700",
  },

  statCount: {
    fontSize: 24,
    color: tokens.color.brand,
    fontWeight: "600",
  },

  statValue: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
  },

  memberCard: {
    padding: 20,
  },

  memberHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: tokens.color.brandSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  deptAvatar: {
    backgroundColor: tokens.color.infoSoft,
  },

  avatarText: {
    ...tokens.type.bodyStrong,
    fontWeight: "800",
    color: tokens.color.brand,
  },

  memberTextCol: {
    flex: 1,
    gap: 3,
  },

  memberName: {
    ...tokens.type.bodyStrong,
    fontSize: 16,
    color: tokens.color.brand,
  },

  memberMeta: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
  },

  headBadge: {
    ...tokens.type.caption,
    fontWeight: "700",
    color: tokens.color.brand,
  },

  adminBadge: {
    ...tokens.type.caption,
    fontWeight: "700",
    color: tokens.color.accentStrong,
  },

  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
  },

  switchText: {
    flex: 1,
    gap: 3,
  },

  pipelineRow: {
    flexDirection: "row",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: tokens.color.border,
  },

  pipelineStat: {
    flex: 1,
    gap: 2,
  },

  pipelineStatLabel: {
    ...tokens.type.micro,
    letterSpacing: 0,
    color: tokens.color.inkFaint,
  },

  pipelineStatCount: {
    ...tokens.type.bodyStrong,
    color: tokens.color.ink,
  },

  valueRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 10,
  },

  valueText: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
  },

  expandArea: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: tokens.color.border,
    gap: 8,
  },

  expandLabel: {
    ...tokens.type.micro,
    letterSpacing: 0,
    textTransform: "uppercase",
    color: tokens.color.inkFaint,
  },

  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  busy: {
    alignSelf: "flex-start",
    marginTop: 4,
  },

  emptyHint: {
    ...tokens.type.caption,
    color: tokens.color.inkFaint,
  },

  formCard: {
    padding: 24,
    maxWidth: 760,
    width: "100%",
    marginBottom: 16,
  },

  fieldLabel: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
    marginBottom: 6,
    marginTop: 4,
  },

  formHint: {
    ...tokens.type.caption,
    color: tokens.color.inkMuted,
    marginTop: -6,
    marginBottom: 16,
  },

  formHintStrong: {
    ...tokens.type.caption,
    fontWeight: "700",
    color: tokens.color.ink,
  },

  formSegmented: {
    marginBottom: 16,
  },
});

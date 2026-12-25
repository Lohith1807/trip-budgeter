import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BookUser, Eye, Lock, Search, Trash2, UserPlus, X } from 'lucide-react';
import { membersApi } from '../api/endpoints';
import { getApiError } from '../api/client';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { PaymentLogo } from '../components/PaymentLogo';
import {
  ActionMenu,
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  ListCardSkeleton,
  MemberOverviewSkeleton,
  MembersPageSkeleton,
  PageHeader,
  ProgressBar,
  Select,
  StatusDot,
} from '../components/ui';
import {
  formatDateShort,
  formatINR,
  paiseToInput,
  pluralize,
} from '../utils/money';
import { ROLE_LABEL, TRANSACTION_STATUS_META } from '../utils/constants';
import { formatContactLine, formatPhone, normalizePhone } from '../utils/phone';

export function TripMembersPage() {
  const { tripId } = useParams();
  const toast = useToast();
  const confirm = useConfirm();
  const cachedBundle = membersApi.peekBundle(tripId);
  const [trip, setTrip] = useState(cachedBundle?.trip || null);
  const [members, setMembers] = useState(cachedBundle?.members || []);
  const [myBudget, setMyBudget] = useState(cachedBundle?.myBudget || null);
  const [permissions, setPermissions] = useState(
    cachedBundle?.permissions || {
      canInvite: false,
      canChangeRoles: false,
      canImportContacts: false,
    }
  );
  const [contact, setContact] = useState('');
  const [personalBudget, setPersonalBudget] = useState('');
  const [role, setRole] = useState('MEMBER');
  const [loading, setLoading] = useState(!cachedBundle);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [contactsOpen, setContactsOpen] = useState(false);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [savedContacts, setSavedContacts] = useState([]);
  const [contactQuery, setContactQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const contactBoxRef = useRef(null);

  const [selectedOverview, setSelectedOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [editBudgetInput, setEditBudgetInput] = useState('');

  const load = async () => {
    const hit = membersApi.peekBundle(tripId);
    if (hit) {
      setTrip(hit.trip || null);
      setMembers(hit.members || []);
      setMyBudget(hit.myBudget || null);
      setPermissions(hit.permissions || { canInvite: false, canChangeRoles: false, canImportContacts: false });
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const bundle = await membersApi.listBundle(tripId);
      setTrip(bundle.trip || null);
      setMembers(bundle.members);
      setMyBudget(bundle.myBudget);
      setPermissions(
        bundle.permissions || {
          canInvite: false,
          canChangeRoles: false,
          canImportContacts: false,
        }
      );
      if (bundle.permissions?.canImportContacts) {
        membersApi.contacts(tripId).then(setSavedContacts).catch(() => {});
      }
    } catch (err) {
      if (!hit) setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [tripId]);

  useEffect(() => {
    if (!showSuggestions) return;
    const onDocClick = (e) => {
      if (contactBoxRef.current && !contactBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setShowSuggestions(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [showSuggestions]);

  const handleInvite = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await membersApi.add(tripId, {
        contact: contact.trim(),
        role,
        personalBudget: personalBudget.trim(),
      });
      setContact('');
      setPersonalBudget('');
      toast.success('Member added with a private budget');
      await load();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const supportsDeviceContacts =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof navigator.contacts?.select === 'function';

  const openSavedContactsModal = async () => {
    setError('');
    setContactQuery('');
    setContactsOpen(true);
    setContactsLoading(true);
    try {
      const list = await membersApi.contacts(tripId);
      setSavedContacts(list);
    } catch {
      setSavedContacts([]);
    } finally {
      setContactsLoading(false);
    }
  };

  const openContactsPicker = async () => {
    setError('');
    if (supportsDeviceContacts) {
      try {
        const picked = await navigator.contacts.select(['name', 'tel', 'email'], {
          multiple: false,
        });
        const person = picked?.[0];
        if (!person) return;
        const rawPhone = person.tel?.[0] || '';
        const rawEmail = person.email?.[0] || '';
        const normalized = rawPhone ? normalizePhone(rawPhone) : null;
        const value = normalized ? formatPhone(normalized) : rawPhone || rawEmail;
        if (!value) {
          toast.info('Selected contact has no phone number or email');
          return;
        }
        setContact(value);
        toast.success(`Selected ${person.name?.[0] || value} — enter their budget to add`);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
        // Fall through to past trip contacts modal if browser/OS rejects Contact Picker
      }
    }
    await openSavedContactsModal();
  };

  const selectSuggestedContact = (c) => {
    const value = c.phone ? formatPhone(c.phone) : c.email;
    setContact(value);
    setContactsOpen(false);
    setShowSuggestions(false);
    toast.success(`Selected ${c.name} — enter their budget to add`);
  };

  const openMemberOverview = async (userId) => {
    setError('');
    setOverviewLoading(true);
    try {
      const data = await membersApi.overview(tripId, userId);
      setSelectedOverview(data);
      setEditBudgetInput(paiseToInput(data.budget.budgetPaise));
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setOverviewLoading(false);
    }
  };

  const handleUpdateFriendBudget = async (e) => {
    e.preventDefault();
    if (!selectedOverview) return;
    try {
      await membersApi.update(tripId, selectedOverview.member.userId, {
        personalBudget: editBudgetInput.trim(),
      });
      toast.success(`Updated ${selectedOverview.member.name}'s budget`);
      await openMemberOverview(selectedOverview.member.userId);
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleRoleChange = async (userId, nextRole) => {
    setError('');
    try {
      await membersApi.updateRole(tripId, userId, nextRole);
      toast.success('Member role updated');
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleRemove = async (userId) => {
    const target = members.find((m) => m.userId === userId);
    const ok = await confirm({
      title: 'Remove member',
      message: `Remove ${target?.name || 'this member'} from the trip?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    setError('');
    try {
      await membersApi.remove(tripId, userId);
      toast.success('Member removed');
      await load();
    } catch (err) {
      setError(getApiError(err));
    }
  };

  if (loading) return <MembersPageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Members · ${trip?.name || ''}`}
        subtitle="Each member has a private budget visible only to them and Trip Planners"
      />

      {error && <AlertBanner tone="danger">{error}</AlertBanner>}

      {/* Only the signed-in user's own budget */}
      {myBudget && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-ink">My personal budget</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted">
              <Lock className="h-3.5 w-3.5" />
              Only visible to you
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-muted">Budget</div>
              <div className="num mt-1 font-mono text-xl font-medium text-ink">
                {formatINR(myBudget.budgetPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">Spent</div>
              <div className="num mt-1 font-mono text-xl font-medium text-ink">
                {formatINR(myBudget.spentPaise)}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">Remaining</div>
              <div
                className={`num mt-1 font-mono text-xl font-medium ${
                  myBudget.remainingPaise >= 0 ? 'text-pos' : 'text-neg'
                }`}
              >
                {formatINR(myBudget.remainingPaise)}
              </div>
            </div>
          </div>
          <ProgressBar percent={myBudget.usagePercent} />
          {myBudget.highestWarning && (
            <AlertBanner tone={myBudget.highestWarning.threshold >= 90 ? 'danger' : 'warning'}>
              You reached {myBudget.usagePercent}% of your personal budget
            </AlertBanner>
          )}
        </Card>
      )}

      {/* Add friend form — quiet neutral surface */}
      {permissions.canInvite && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-ink">Add friend</h2>
            <Button type="button" variant="secondary" size="sm" onClick={openContactsPicker}>
              <BookUser className="h-3.5 w-3.5 text-muted" />
              From contacts
            </Button>
          </div>
          <form onSubmit={handleInvite} className="grid gap-3 sm:grid-cols-12 sm:items-end">
            <div ref={contactBoxRef} className="relative sm:col-span-4">
              <Input
                label="Name, phone, or email"
                type="text"
                placeholder="Enter name, phone, or email"
                value={contact}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setContact(e.target.value);
                  setShowSuggestions(true);
                }}
                autoComplete="off"
                required
              />
              {showSuggestions &&
                (() => {
                  const q = contact.trim().toLowerCase();
                  const matches = savedContacts.filter((c) => {
                    if (!q) return true;
                    const phonePlain = (c.phone || '').replace(/\s+/g, '').toLowerCase();
                    return (
                      c.name.toLowerCase().includes(q) ||
                      phonePlain.includes(q.replace(/\s+/g, '')) ||
                      (c.email || '').toLowerCase().includes(q) ||
                      (c.tripNames || []).some((tn) => tn.toLowerCase().includes(q))
                    );
                  });
                  if (matches.length === 0) return null;
                  return (
                    <div className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float toast-enter">
                      <div className="px-2.5 py-1 text-[11px] font-medium text-muted">
                        From your past trips
                      </div>
                      {matches.slice(0, 8).map((c) => (
                        <button
                          key={c.userId}
                          type="button"
                          onClick={() => selectSuggestedContact(c)}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-subtle"
                        >
                          <Avatar name={c.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs sm:text-sm font-medium text-ink">
                                {c.name}
                              </span>
                              {c.tripNames?.length > 0 && (
                                <span className="shrink-0 truncate text-[11px] text-muted max-w-[110px]">
                                  {c.tripNames.slice(0, 2).join(', ')}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-muted">
                              {formatContactLine(c)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  );
                })()}
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Personal budget (INR)"
                inputMode="decimal"
                placeholder="Enter budget"
                value={personalBudget}
                onChange={(e) => setPersonalBudget(e.target.value)}
                required
              />
            </div>
            <div className="sm:col-span-3">
              <Select
                label="Role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                options={[
                  { value: 'MEMBER', label: ROLE_LABEL.MEMBER },
                  { value: 'ADMIN', label: ROLE_LABEL.ADMIN },
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" loading={submitting} className="w-full h-10">
                <UserPlus className="h-4 w-4" />
                Add
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Member roster — no friend budgets in list view */}
      <Card className="divide-y divide-line overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 text-xs text-muted">
          <span>{pluralize(members.length, 'member')}</span>
          <span>Budgets hidden from list</span>
        </div>
        {members.map((m) => {
          const actions = [];
          if (m.permissions?.canViewOverview) {
            actions.push({
              label: m.isSelf ? 'My expenses' : 'View budget',
              icon: Eye,
              onClick: () => openMemberOverview(m.userId),
            });
          }
          if (m.permissions?.canRemove) {
            actions.push({
              label: 'Remove',
              icon: Trash2,
              tone: 'danger',
              onClick: () => handleRemove(m.userId),
            });
          }

          return (
            <div key={m.userId} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={m.name} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink">
                    {m.name}
                    {m.isSelf && <span className="ml-1.5 text-xs font-normal text-muted">You</span>}
                  </div>
                  <div className="truncate text-xs text-muted">{formatContactLine(m)}</div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {m.permissions?.canChangeRole ? (
                  <Select
                    size="sm"
                    className="w-[140px] sm:w-44"
                    value={m.role}
                    onChange={(e) => handleRoleChange(m.userId, e.target.value)}
                    options={[
                      { value: 'MEMBER', label: ROLE_LABEL.MEMBER },
                      { value: 'ADMIN', label: ROLE_LABEL.ADMIN },
                    ]}
                  />
                ) : (
                  <Badge>{ROLE_LABEL[m.role]}</Badge>
                )}

                <ActionMenu items={actions} label={`Actions for ${m.name}`} />
              </div>
            </div>
          );
        })}
      </Card>

      {/* On-click private member overview modal */}
      {(selectedOverview || overviewLoading) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedOverview(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-float space-y-5 toast-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {overviewLoading ? (
              <MemberOverviewSkeleton />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={selectedOverview.member.name} size="lg" />
                    <div>
                      <h3 className="text-base font-medium text-ink">
                        {selectedOverview.member.name}
                      </h3>
                      <p className="text-xs text-muted">
                        {formatContactLine(selectedOverview.member)} · {ROLE_LABEL[selectedOverview.member.role]}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOverview(null)}
                    className="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-lg border border-line bg-subtle p-4 space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <div className="text-xs text-muted">Budget</div>
                      <div className="num mt-1 font-mono text-lg font-medium text-ink">
                        {formatINR(selectedOverview.budget.budgetPaise)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted">Spent</div>
                      <div className="num mt-1 font-mono text-lg font-medium text-ink">
                        {formatINR(selectedOverview.budget.spentPaise)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-muted">Remaining</div>
                      <div
                        className={`num mt-1 font-mono text-lg font-medium ${
                          selectedOverview.budget.remainingPaise >= 0 ? 'text-pos' : 'text-neg'
                        }`}
                      >
                        {formatINR(selectedOverview.budget.remainingPaise)}
                      </div>
                    </div>
                  </div>
                  <ProgressBar percent={selectedOverview.budget.usagePercent} />
                  {selectedOverview.permissions?.canEditBudget && (
                    <form onSubmit={handleUpdateFriendBudget} className="flex items-end gap-2">
                      <div className="flex-1">
                        <Input
                          label="Update personal budget (INR)"
                          inputMode="decimal"
                          value={editBudgetInput}
                          onChange={(e) => setEditBudgetInput(e.target.value)}
                          required
                        />
                      </div>
                      <Button type="submit" className="h-10">
                        Save
                      </Button>
                    </form>
                  )}
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-medium text-muted">
                    {pluralize(selectedOverview.expenses.length, 'expense')}
                  </h4>
                  {selectedOverview.expenses.length === 0 ? (
                    <p className="rounded-lg border border-line p-6 text-center text-xs text-muted">
                      No expenses recorded yet
                    </p>
                  ) : (
                    <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                      {selectedOverview.expenses.map((ex) => {
                        const st =
                          TRANSACTION_STATUS_META[ex.status] || TRANSACTION_STATUS_META.USER_REPORTED;
                        return (
                          <div key={ex.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-ink">{ex.title}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                                <span>
                                  {formatDateShort(ex.expenseDate)} · {ex.category} ·
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <PaymentLogo method={ex.paymentMethod} size={13} />
                                  {ex.paymentMethod}
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="num font-mono text-sm font-medium text-ink">
                                {formatINR(ex.amountPaise, { showDecimals: true })}
                              </div>
                              <div className="mt-0.5 flex justify-end">
                                <StatusDot label={st.label} dot={st.dot} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Add from contacts modal */}
      {contactsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setContactsOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-float space-y-4 toast-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-medium text-ink">Contacts from past trips</h3>
                <p className="text-xs text-muted">
                  Pick a friend you travelled with, or type any phone/email directly
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactsOpen(false)}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!supportsDeviceContacts && (
              <p className="rounded-lg border border-line bg-subtle px-3 py-2 text-xs text-muted">
                This browser does not allow opening phone contacts directly (supported in Chrome on
                Android). Choose a past trip contact below or type their phone number.
              </p>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={contactQuery}
                onChange={(e) => setContactQuery(e.target.value)}
                placeholder="Search name, phone, or email"
                className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-muted outline-none focus:border-brand"
              />
            </div>

            {contactsLoading ? (
              <ListCardSkeleton rows={3} hasAvatar />
            ) : (
              (() => {
                const q = contactQuery.trim().toLowerCase();
                const merged = savedContacts
                  .map((c) => ({
                    ...c,
                    key: c.userId,
                    source: c.tripNames?.length ? c.tripNames.slice(0, 2).join(', ') : 'Past trip',
                  }))
                  .filter((c) => {
                    if (!q) return true;
                    return (
                      c.name.toLowerCase().includes(q) ||
                      (c.phone || '').replace(/\s+/g, '').toLowerCase().includes(q.replace(/\s+/g, '')) ||
                      (c.email || '').toLowerCase().includes(q) ||
                      (c.tripNames || []).some((tn) => tn.toLowerCase().includes(q))
                    );
                  });

                if (merged.length === 0) {
                  return (
                    <p className="rounded-lg border border-line py-8 text-center text-xs text-muted">
                      No matching contacts yet
                    </p>
                  );
                }

                return (
                  <div className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                    {merged.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => selectSuggestedContact(c)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-subtle"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={c.name} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-ink">{c.name}</div>
                            <div className="truncate text-xs text-muted">{formatContactLine(c)}</div>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-muted">{c.source}</span>
                      </button>
                    ))}
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}
    </div>
  );
}

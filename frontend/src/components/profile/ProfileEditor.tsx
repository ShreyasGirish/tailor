"use client";

import { PencilSimple, Plus, Trash, UploadSimple } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { InlineError } from "@/components/ui/InlineError";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { TailorLoader } from "@/components/ui/TailorLoader";
import {
  createSectionItem,
  deleteSectionItem,
  fetchMasterProfile,
  fetchMe,
  fetchResumes,
  updateCareerProfile,
  updateSectionItem,
  uploadAndParseResume,
} from "@/lib/api";
import { getCached, setCached } from "@/lib/cache";
import { createClient } from "@/lib/supabase/client";
import type {
  AchievementRecord,
  CareerProfile,
  CertificationRecord,
  EducationRecord,
  ExperienceRecord,
  MasterProfile,
  ProfileSectionName,
  ProjectRecord,
  ResumeRecord,
  SkillCategory,
  SkillRecord,
} from "@/lib/types";

const INPUT_CLASS =
  "input-dossier h-9 w-full px-3 text-[13px]";

const TEXTAREA_CLASS =
  "input-dossier w-full px-3 py-2 text-[13px] leading-[20px]";

const LABEL_CLASS =
  "mb-1 block text-[12px] font-semibold text-[var(--color-ink)]";

const PRIMARY_BTN = "btn-primary h-9 px-3.5 text-[13px]";

const SECONDARY_BTN = "btn-secondary h-8 px-3 text-[12px]";

function linesToArray(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function csvToArray(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ProfileEditor() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [careerLevel, setCareerLevel] = useState<string | null>(null);
  const [master, setMaster] = useState<MasterProfile | null>(null);
  const [pendingResumes, setPendingResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingPersonal, setEditingPersonal] = useState(false);
  const [personalForm, setPersonalForm] = useState<Partial<CareerProfile>>({});
  const [targetRolesInput, setTargetRolesInput] = useState("");
  const [preferredLocationsInput, setPreferredLocationsInput] = useState("");
  const [savingPersonal, setSavingPersonal] = useState(false);

  const [activeAdd, setActiveAdd] = useState<ProfileSectionName | null>(null);
  const [editingItem, setEditingItem] = useState<{ section: ProfileSectionName; id: string } | null>(null);
  const [savingSection, setSavingSection] = useState(false);
  const [deletingLabel, setDeletingLabel] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const cachedMaster = getCached<MasterProfile>("profile:master");
    const cachedResumes = getCached<ResumeRecord[]>("profile:resumes");
    const cachedLevel = getCached<string | null>("profile:careerLevel");

    if (cachedMaster) {
      setMaster(cachedMaster);
      setPersonalForm(cachedMaster.profile);
      setTargetRolesInput((cachedMaster.profile.target_roles ?? []).join(", "));
      setPreferredLocationsInput((cachedMaster.profile.preferred_locations ?? []).join(", "));
      if (cachedResumes) {
        setPendingResumes(cachedResumes.filter((item) => item.status === "pending_review"));
      }
      if (cachedLevel !== null) {
        setCareerLevel(cachedLevel);
      }
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.replace("/login?next=/profile");
        return;
      }

      setAccessToken(session.access_token);
      const [me, profileData, resumes] = await Promise.all([
        fetchMe(session.access_token),
        fetchMasterProfile(session.access_token),
        fetchResumes(session.access_token),
      ]);

      if (!me.onboarding_completed) {
        router.replace("/onboarding");
        return;
      }
      setCareerLevel(me.career_level);
      setCached("profile:careerLevel", me.career_level);

      setMaster(profileData);
      setCached("profile:master", profileData);
      setPersonalForm(profileData.profile);
      setTargetRolesInput((profileData.profile.target_roles ?? []).join(", "));
      setPreferredLocationsInput((profileData.profile.preferred_locations ?? []).join(", "));
      setPendingResumes(resumes.filter((item) => item.status === "pending_review"));
      setCached("profile:resumes", resumes);
    } catch (err) {
      if (!cachedMaster) {
        setError(err instanceof Error ? err.message : "Could not load Master Career Profile.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !accessToken) return;

    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const record = await uploadAndParseResume(accessToken, file);
      router.push(`/profile/verify/${record.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resume upload and parsing failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSavePersonal(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setSavingPersonal(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateCareerProfile(accessToken, {
        full_name: personalForm.full_name || null,
        headline: personalForm.headline || null,
        email: personalForm.email || null,
        phone: personalForm.phone || null,
        location: personalForm.location || null,
        linkedin_url: personalForm.linkedin_url || null,
        github_url: personalForm.github_url || null,
        portfolio_url: personalForm.portfolio_url || null,
        summary: personalForm.summary || null,
        target_roles: csvToArray(targetRolesInput),
        preferred_locations: csvToArray(preferredLocationsInput),
        work_authorization: personalForm.work_authorization || null,
        availability: personalForm.availability || null,
      });
      setMaster((prev) => {
        if (!prev) return prev;
        const next = { ...prev, profile: updated };
        setCached("profile:master", next);
        return next;
      });
      setEditingPersonal(false);
      setNotice("Personal details saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save personal details.");
    } finally {
      setSavingPersonal(false);
    }
  }

  async function handleSaveItem(
    section: ProfileSectionName,
    payload: Record<string, unknown>,
    existingId?: string
  ) {
    if (!accessToken) return;
    setSavingSection(true);
    setError(null);
    setNotice(null);
    try {
      if (existingId) {
        await updateSectionItem(accessToken, section, existingId, payload);
      } else {
        await createSectionItem(accessToken, section, payload);
      }
      const refreshed = await fetchMasterProfile(accessToken);
      setMaster(refreshed);
      setCached("profile:master", refreshed);
      setActiveAdd(null);
      setEditingItem(null);
      setNotice("Section updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not save ${section} entry.`);
    } finally {
      setSavingSection(false);
    }
  }

  async function handleDeleteItem(section: ProfileSectionName, id: string, label?: string) {
    if (!accessToken || !master) return;
    const previousMaster = master;
    const targetLabel = label?.trim() || `${section} entry`;
    setDeletingLabel(targetLabel);
    setError(null);
    setNotice(null);

    const optimisticMaster: MasterProfile = {
      ...master,
      [section]: (master[section] as Array<{ id: string }>).filter((entry) => entry.id !== id),
    } as MasterProfile;
    setMaster(optimisticMaster);
    setCached("profile:master", optimisticMaster);

    try {
      await deleteSectionItem(accessToken, section, id);
      const refreshed = await fetchMasterProfile(accessToken);
      setMaster(refreshed);
      setCached("profile:master", refreshed);
      setNotice(`Removed ${targetLabel}.`);
    } catch (err) {
      setMaster(previousMaster);
      setCached("profile:master", previousMaster);
      setError(err instanceof Error ? err.message : `Could not remove ${targetLabel}.`);
    } finally {
      setDeletingLabel(null);
    }
  }

  const uploadControl = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />
      <button
        type="button"
        disabled={uploading || loading}
        onClick={() => fileInputRef.current?.click()}
        className={PRIMARY_BTN}
      >
        {uploading ? (
          <TailorLoader size="sm" tone="inverse" label="Parsing resume" />
        ) : (
          <>
            <UploadSimple size={15} weight="regular" aria-hidden="true" />
            Upload resume
          </>
        )}
      </button>
    </>
  );

  if (loading) {
    return (
      <div className="space-y-8" aria-busy="true">
        <div className="space-y-2 border-b border-[var(--color-border)] pb-6">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="sheet-dossier p-6 space-y-5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-4 w-72" />
          <div className="border-t border-[var(--color-border)] pt-5 space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    );
  }

  if (!master) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Profile"
          description="Your verified Master Career Profile."
          action={uploadControl}
        />
        <InlineError
          message={error ?? "Could not load your Master Career Profile."}
          onRetry={() => void loadAll()}
        />
      </div>
    );
  }

  const { profile } = master;
  const isProfileEmpty =
    !profile.full_name &&
    !profile.summary &&
    master.experience.length === 0 &&
    master.education.length === 0 &&
    master.projects.length === 0 &&
    master.skills.length === 0 &&
    master.certifications.length === 0 &&
    master.achievements.length === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Your verified Master Career Profile. AI tailoring uses only approved entries here."
        action={uploadControl}
      />

      {isProfileEmpty && !uploading ? (
        <div className="panel-dossier flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
              Build your Master Career Profile
            </p>
            <p className="mt-0.5 text-[13px] text-[var(--color-muted)]">
              Upload an existing PDF or DOCX resume to extract your background automatically, or fill out the sections below.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary h-8 px-3 text-[12px]"
          >
            <UploadSimple size={14} aria-hidden="true" />
            Upload PDF / DOCX
          </button>
        </div>
      ) : null}

      {deletingLabel ? (
        <div className="flex items-center gap-2 rounded-[4px] border-[1.5px] border-[var(--color-ink)] bg-[var(--color-surface-subtle)] px-4 py-2 text-[13px] font-medium text-[var(--color-ink)]">
          <TailorLoader size="sm" label={`Deleting ${deletingLabel}...`} />
        </div>
      ) : null}

      {uploading ? (
        <div className="panel-dossier flex items-center justify-between gap-4 px-5 py-4">
          <div>
            <p className="text-[13px] font-semibold text-[var(--color-ink)]">
              Extracting and structuring your resume
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--color-muted)]">
              Saving the original file privately, running AI extraction, and flagging uncertain fields for review.
            </p>
          </div>
          <TailorLoader label="Parsing" />
        </div>
      ) : null}

      {error ? <InlineError message={error} /> : null}
      {notice ? (
        <p className="rounded-[4px] border-[1.5px] border-[var(--color-ok-border)] bg-[var(--color-ok-surface)] px-4 py-2.5 text-[13px] font-medium text-[var(--color-ok)]">
          {notice}
        </p>
      ) : null}

      {pendingResumes.length > 0 ? (
        <div className="panel-dossier flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]">
          <div>
            <p className="font-semibold text-[var(--color-ink)]">
              Parsed resume awaiting verification
            </p>
            <p className="text-[var(--color-muted)]">
              {pendingResumes[0].file_name ?? pendingResumes[0].title} has{" "}
              <span className="font-mono-data font-medium text-[var(--color-info)]">
                {pendingResumes[0].uncertain_fields.length}
              </span>{" "}
              flagged fields to review before saving.
            </p>
          </div>
          <Link
            href={`/profile/verify/${pendingResumes[0].id}`}
            className="btn-primary h-8 px-3 text-[12px]"
          >
            Review draft
          </Link>
        </div>
      ) : null}

      {/* Single document-style ivory dossier sheet with hairline section dividers */}
      <div className="sheet-dossier">
        {/* 1. Personal Details & Preferences */}
        <section className="px-6 py-6" aria-labelledby="sec-personal">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="sec-personal" className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
                Personal details
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--color-muted)]">
                Contact header and target role preferences.
              </p>
            </div>
            {!editingPersonal ? (
              <button
                type="button"
                onClick={() => {
                  setPersonalForm(profile);
                  setTargetRolesInput((profile.target_roles ?? []).join(", "));
                  setPreferredLocationsInput((profile.preferred_locations ?? []).join(", "));
                  setEditingPersonal(true);
                }}
                className={SECONDARY_BTN}
              >
                <PencilSimple size={13} aria-hidden="true" />
                Edit
              </button>
            ) : null}
          </div>

          {editingPersonal ? (
            <form onSubmit={(e) => void handleSavePersonal(e)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-name">Full name</label>
                  <input
                    id="pf-name"
                    className={INPUT_CLASS}
                    value={personalForm.full_name ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, full_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-headline">Headline</label>
                  <input
                    id="pf-headline"
                    className={INPUT_CLASS}
                    value={personalForm.headline ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, headline: e.target.value })}
                    placeholder="e.g. Backend Engineer"
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-email">Email</label>
                  <input
                    id="pf-email"
                    className={INPUT_CLASS}
                    value={personalForm.email ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-phone">Phone</label>
                  <input
                    id="pf-phone"
                    className={INPUT_CLASS}
                    value={personalForm.phone ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-location">Location</label>
                  <input
                    id="pf-location"
                    className={INPUT_CLASS}
                    value={personalForm.location ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, location: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-linkedin">LinkedIn URL</label>
                  <input
                    id="pf-linkedin"
                    className={INPUT_CLASS}
                    value={personalForm.linkedin_url ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, linkedin_url: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-github">GitHub URL</label>
                  <input
                    id="pf-github"
                    className={INPUT_CLASS}
                    value={personalForm.github_url ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, github_url: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-portfolio">Portfolio URL</label>
                  <input
                    id="pf-portfolio"
                    className={INPUT_CLASS}
                    value={personalForm.portfolio_url ?? ""}
                    onChange={(e) => setPersonalForm({ ...personalForm, portfolio_url: e.target.value })}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-roles">Target roles (comma-separated)</label>
                  <input
                    id="pf-roles"
                    className={INPUT_CLASS}
                    value={targetRolesInput}
                    onChange={(e) => setTargetRolesInput(e.target.value)}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="pf-locs">Preferred locations (comma-separated)</label>
                  <input
                    id="pf-locs"
                    className={INPUT_CLASS}
                    value={preferredLocationsInput}
                    onChange={(e) => setPreferredLocationsInput(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="pf-summary">Summary</label>
                <textarea
                  id="pf-summary"
                  rows={3}
                  className={TEXTAREA_CLASS}
                  value={personalForm.summary ?? ""}
                  onChange={(e) => setPersonalForm({ ...personalForm, summary: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" disabled={savingPersonal} className={PRIMARY_BTN}>
                  {savingPersonal ? "Saving" : "Save details"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPersonal(false)}
                  className={SECONDARY_BTN}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <dl className="mt-4 grid gap-x-8 gap-y-2.5 text-[13px] sm:grid-cols-2">
              <DetailRow label="Name" value={profile.full_name} />
              <DetailRow label="Headline" value={profile.headline} />
              <DetailRow label="Email" value={profile.email} />
              <DetailRow label="Phone" value={profile.phone} />
              <DetailRow label="Location" value={profile.location} />
              <DetailRow label="Target roles" value={(profile.target_roles ?? []).join(", ")} />
              {profile.summary ? (
                <div className="sm:col-span-2 pt-2 border-t border-[var(--color-border)]">
                  <dt className="text-[12px] text-[var(--color-muted)]">Summary</dt>
                  <dd className="mt-1 max-w-[68ch] leading-[22px] text-[var(--color-ink-secondary)]">
                    {profile.summary}
                  </dd>
                </div>
              ) : null}
            </dl>
          )}
        </section>

        {/* 2. Experience */}
        <section className="border-t border-[var(--color-border)] px-6 py-6" aria-labelledby="sec-exp">
          <SectionHeader
            id="sec-exp"
            title="Experience"
            count={master.experience.length}
            onAdd={() => {
              setEditingItem(null);
              setActiveAdd("experience");
            }}
          />
          {activeAdd === "experience" ? (
            <ExperienceForm
              saving={savingSection}
              onCancel={() => setActiveAdd(null)}
              onSubmit={(payload) => void handleSaveItem("experience", payload)}
            />
          ) : null}
          {master.experience.length === 0 && activeAdd !== "experience" ? (
            <p className="mt-3 text-[13px] text-[var(--color-muted)]">
              No experience entries added yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {master.experience.map((item: ExperienceRecord) =>
                editingItem?.section === "experience" && editingItem.id === item.id ? (
                  <ExperienceForm
                    key={item.id}
                    initial={item}
                    saving={savingSection}
                    onCancel={() => setEditingItem(null)}
                    onSubmit={(payload) => void handleSaveItem("experience", payload, item.id)}
                  />
                ) : (
                  <article key={item.id} className="py-4 first:pt-1">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-[14px] font-semibold text-[var(--color-ink)]">
                          {item.title}
                        </h3>
                        <p className="text-[13px] text-[var(--color-ink-secondary)]">
                          {item.company}
                          {item.location ? `, ${item.location}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                          {formatDateRange(item.start_date, item.end_date, item.is_current)}
                        </span>
                        <ItemActions
                          onEdit={() => {
                            setActiveAdd(null);
                            setEditingItem({ section: "experience", id: item.id });
                          }}
                          onDelete={() => void handleDeleteItem("experience", item.id, item.title)}
                        />
                      </div>
                    </div>
                    {item.bullets.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-[20px] text-[var(--color-ink-secondary)]">
                        {item.bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    ) : null}
                  </article>
                )
              )}
            </div>
          )}
        </section>

        {/* 3. Education */}
        <section className="border-t border-[var(--color-border)] px-6 py-6" aria-labelledby="sec-edu">
          <SectionHeader
            id="sec-edu"
            title="Education"
            count={master.education.length}
            onAdd={() => {
              setEditingItem(null);
              setActiveAdd("education");
            }}
          />
          {activeAdd === "education" ? (
            <EducationForm
              saving={savingSection}
              onCancel={() => setActiveAdd(null)}
              onSubmit={(payload) => void handleSaveItem("education", payload)}
            />
          ) : null}
          {master.education.length === 0 && activeAdd !== "education" ? (
            <p className="mt-3 text-[13px] text-[var(--color-muted)]">
              No education entries added yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {master.education.map((item: EducationRecord) =>
                editingItem?.section === "education" && editingItem.id === item.id ? (
                  <EducationForm
                    key={item.id}
                    initial={item}
                    saving={savingSection}
                    onCancel={() => setEditingItem(null)}
                    onSubmit={(payload) => void handleSaveItem("education", payload, item.id)}
                  />
                ) : (
                  <article key={item.id} className="flex items-start justify-between gap-4 py-3.5 first:pt-1">
                    <div>
                      <h3 className="text-[14px] font-semibold text-[var(--color-ink)]">
                        {item.degree}
                        {item.field_of_study ? `, ${item.field_of_study}` : ""}
                      </h3>
                      <p className="text-[13px] text-[var(--color-ink-secondary)]">
                        {item.institution}
                        {item.grade ? ` (${item.grade})` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                        {formatDateRange(item.start_date, item.end_date, item.is_current)}
                      </span>
                      <ItemActions
                        onEdit={() => {
                          setActiveAdd(null);
                          setEditingItem({ section: "education", id: item.id });
                        }}
                        onDelete={() => void handleDeleteItem("education", item.id, item.degree)}
                      />
                    </div>
                  </article>
                )
              )}
            </div>
          )}
        </section>

        {/* 4. Projects */}
        <section className="border-t border-[var(--color-border)] px-6 py-6" aria-labelledby="sec-proj">
          <SectionHeader
            id="sec-proj"
            title="Projects"
            count={master.projects.length}
            onAdd={() => {
              setEditingItem(null);
              setActiveAdd("projects");
            }}
          />
          {activeAdd === "projects" ? (
            <ProjectForm
              saving={savingSection}
              onCancel={() => setActiveAdd(null)}
              onSubmit={(payload) => void handleSaveItem("projects", payload)}
            />
          ) : null}
          {master.projects.length === 0 && activeAdd !== "projects" ? (
            <p className="mt-3 text-[13px] text-[var(--color-muted)]">
              No projects added yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {master.projects.map((item: ProjectRecord) =>
                editingItem?.section === "projects" && editingItem.id === item.id ? (
                  <ProjectForm
                    key={item.id}
                    initial={item}
                    saving={savingSection}
                    onCancel={() => setEditingItem(null)}
                    onSubmit={(payload) => void handleSaveItem("projects", payload, item.id)}
                  />
                ) : (
                  <article key={item.id} className="py-3.5 first:pt-1">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-[14px] font-semibold text-[var(--color-ink)]">{item.name}</h3>
                        {item.description ? (
                          <p className="mt-0.5 text-[13px] text-[var(--color-ink-secondary)]">
                            {item.description}
                          </p>
                        ) : null}
                        {item.technologies.length > 0 ? (
                          <p className="mt-1 font-mono-data text-[12px] text-[var(--color-muted)]">
                            {item.technologies.join(", ")}
                          </p>
                        ) : null}
                      </div>
                      <ItemActions
                        onEdit={() => {
                          setActiveAdd(null);
                          setEditingItem({ section: "projects", id: item.id });
                        }}
                        onDelete={() => void handleDeleteItem("projects", item.id, item.name)}
                      />
                    </div>
                  </article>
                )
              )}
            </div>
          )}
        </section>

        {/* 5. Skills */}
        <section className="border-t border-[var(--color-border)] px-6 py-6" aria-labelledby="sec-skills">
          <SectionHeader
            id="sec-skills"
            title="Skills"
            count={master.skills.length}
            onAdd={() => {
              setEditingItem(null);
              setActiveAdd("skills");
            }}
          />
          {activeAdd === "skills" ? (
            <SkillForm
              saving={savingSection}
              onCancel={() => setActiveAdd(null)}
              onSubmit={(payload) => void handleSaveItem("skills", payload)}
            />
          ) : null}
          {master.skills.length === 0 && activeAdd !== "skills" ? (
            <p className="mt-3 text-[13px] text-[var(--color-muted)]">
              No skills added yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {master.skills.map((skill: SkillRecord) => (
                <div key={skill.id} className="flex items-center justify-between py-2 text-[13px]">
                  <span className="text-[var(--color-ink)]">{skill.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                      {skill.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem("skills", skill.id, skill.name)}
                      aria-label={`Remove ${skill.name}`}
                      className="cursor-pointer rounded-[4px] p-1 text-[var(--color-muted)] hover:bg-[var(--color-error-surface)] hover:text-[var(--color-error)]"
                    >
                      <Trash size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 6. Certifications */}
        <section className="border-t border-[var(--color-border)] px-6 py-6" aria-labelledby="sec-certs">
          <SectionHeader
            id="sec-certs"
            title="Certifications"
            count={master.certifications.length}
            onAdd={() => {
              setEditingItem(null);
              setActiveAdd("certifications");
            }}
          />
          {activeAdd === "certifications" ? (
            <CertificationForm
              saving={savingSection}
              onCancel={() => setActiveAdd(null)}
              onSubmit={(payload) => void handleSaveItem("certifications", payload)}
            />
          ) : null}
          {master.certifications.length === 0 && activeAdd !== "certifications" ? (
            <p className="mt-3 text-[13px] text-[var(--color-muted)]">
              No certifications added yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {master.certifications.map((item: CertificationRecord) => (
                <div key={item.id} className="flex items-center justify-between py-2.5 text-[13px]">
                  <div>
                    <p className="font-medium text-[var(--color-ink)]">{item.name}</p>
                    {item.issuer ? (
                      <p className="text-[var(--color-muted)]">{item.issuer}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    {item.issue_date ? (
                      <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                        {item.issue_date}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem("certifications", item.id, item.name)}
                      aria-label={`Remove ${item.name}`}
                      className="cursor-pointer rounded-[4px] p-1 text-[var(--color-muted)] hover:bg-[var(--color-error-surface)] hover:text-[var(--color-error)]"
                    >
                      <Trash size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 7. Achievements */}
        <section className="border-t border-[var(--color-border)] px-6 py-6" aria-labelledby="sec-ach">
          <SectionHeader
            id="sec-ach"
            title="Achievements"
            count={master.achievements.length}
            onAdd={() => {
              setEditingItem(null);
              setActiveAdd("achievements");
            }}
          />
          {activeAdd === "achievements" ? (
            <AchievementForm
              saving={savingSection}
              onCancel={() => setActiveAdd(null)}
              onSubmit={(payload) => void handleSaveItem("achievements", payload)}
            />
          ) : null}
          {master.achievements.length === 0 && activeAdd !== "achievements" ? (
            <p className="mt-3 text-[13px] text-[var(--color-muted)]">
              No achievements added yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {master.achievements.map((item: AchievementRecord) => (
                <div key={item.id} className="flex items-start justify-between gap-4 py-2.5 text-[13px]">
                  <div>
                    <p className="font-medium text-[var(--color-ink)]">{item.title}</p>
                    {item.description ? (
                      <p className="mt-0.5 text-[var(--color-ink-secondary)]">{item.description}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    {item.date ? (
                      <span className="font-mono-data text-[12px] text-[var(--color-muted)]">
                        {item.date}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem("achievements", item.id, item.title)}
                      aria-label={`Remove ${item.title}`}
                      className="cursor-pointer rounded-[4px] p-1 text-[var(--color-muted)] hover:bg-[var(--color-error-surface)] hover:text-[var(--color-error)]"
                    >
                      <Trash size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-4 border-b border-[var(--color-border)] pb-2">
      <dt className="shrink-0 text-[var(--color-muted)]">{label}</dt>
      <dd
        className="min-w-0 break-all text-right text-[var(--color-ink)]"
        title={value && value.length > 0 ? value : undefined}
      >
        {value && value.length > 0 ? value : "Not set"}
      </dd>
    </div>
  );
}

function SectionHeader({
  id,
  title,
  count,
  onAdd,
}: {
  id: string;
  title: string;
  count: number;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-baseline gap-2.5">
        <h2 id={id} className="font-heading text-[16px] font-semibold text-[var(--color-ink)]">
          {title}
        </h2>
        <span className="font-mono-data text-[12px] text-[var(--color-muted)]">{count}</span>
      </div>
      <button type="button" onClick={onAdd} className={SECONDARY_BTN}>
        <Plus size={13} aria-hidden="true" />
        Add
      </button>
    </div>
  );
}

function ItemActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onEdit}
        aria-label="Edit entry"
        className="cursor-pointer rounded-[4px] p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
      >
        <PencilSimple size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete entry"
        className="cursor-pointer rounded-[4px] p-1 text-[var(--color-muted)] hover:bg-[var(--color-error-surface)] hover:text-[var(--color-error)]"
      >
        <Trash size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function formatDateRange(start?: string | null, end?: string | null, current?: boolean): string {
  if (!start && !end && !current) return "";
  const left = start || "";
  const right = current ? "Present" : end || "";
  if (left && right) return `${left} – ${right}`;
  return left || right;
}

function ExperienceForm({
  initial,
  saving,
  onSubmit,
  onCancel,
}: {
  initial?: ExperienceRecord;
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [company, setCompany] = useState(initial?.company ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [location, setLocation] = useState(initial?.location ?? "");
  const [startDate, setStartDate] = useState(initial?.start_date ?? "");
  const [endDate, setEndDate] = useState(initial?.end_date ?? "");
  const [isCurrent, setIsCurrent] = useState(initial?.is_current ?? false);
  const [bullets, setBullets] = useState((initial?.bullets ?? []).join("\n"));

  return (
    <form
      className="my-4 space-y-3 border-l-2 border-[var(--color-accent)] pl-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          company: company.trim(),
          title: title.trim(),
          location: location.trim() || null,
          start_date: startDate.trim() || null,
          end_date: isCurrent ? null : endDate.trim() || null,
          is_current: isCurrent,
          bullets: linesToArray(bullets),
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL_CLASS}>Company</label>
          <input required className={INPUT_CLASS} value={company} onChange={(e) => setCompany(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Job title</label>
          <input required className={INPUT_CLASS} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Start date</label>
          <input className={INPUT_CLASS} placeholder="YYYY-MM" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>End date</label>
          <input
            disabled={isCurrent}
            className={INPUT_CLASS}
            placeholder="YYYY-MM"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Location</label>
          <input className={INPUT_CLASS} value={location} onChange={(e) => setLocation(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-[var(--color-ink-secondary)]">
          <input type="checkbox" checked={isCurrent} onChange={(e) => setIsCurrent(e.target.checked)} className="accent-[var(--color-accent)]" />
          Current role
        </label>
      </div>
      <div>
        <label className={LABEL_CLASS}>Bullet points (one per line)</label>
        <textarea rows={3} className={TEXTAREA_CLASS} value={bullets} onChange={(e) => setBullets(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY_BTN}>{saving ? "Saving" : "Save entry"}</button>
        <button type="button" onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
      </div>
    </form>
  );
}

function EducationForm({
  initial,
  saving,
  onSubmit,
  onCancel,
}: {
  initial?: EducationRecord;
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [institution, setInstitution] = useState(initial?.institution ?? "");
  const [degree, setDegree] = useState(initial?.degree ?? "");
  const [field, setField] = useState(initial?.field_of_study ?? "");
  const [startDate, setStartDate] = useState(initial?.start_date ?? "");
  const [endDate, setEndDate] = useState(initial?.end_date ?? "");
  const [grade, setGrade] = useState(initial?.grade ?? "");

  return (
    <form
      className="my-4 space-y-3 border-l-2 border-[var(--color-accent)] pl-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          institution: institution.trim(),
          degree: degree.trim(),
          field_of_study: field.trim() || null,
          start_date: startDate.trim() || null,
          end_date: endDate.trim() || null,
          grade: grade.trim() || null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL_CLASS}>Institution</label>
          <input required className={INPUT_CLASS} value={institution} onChange={(e) => setInstitution(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Degree</label>
          <input required className={INPUT_CLASS} value={degree} onChange={(e) => setDegree(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Field of study</label>
          <input className={INPUT_CLASS} value={field} onChange={(e) => setField(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Grade / GPA</label>
          <input className={INPUT_CLASS} value={grade} onChange={(e) => setGrade(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Start date</label>
          <input className={INPUT_CLASS} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>End date</label>
          <input className={INPUT_CLASS} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY_BTN}>{saving ? "Saving" : "Save entry"}</button>
        <button type="button" onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
      </div>
    </form>
  );
}

function ProjectForm({
  initial,
  saving,
  onSubmit,
  onCancel,
}: {
  initial?: ProjectRecord;
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [technologies, setTechnologies] = useState((initial?.technologies ?? []).join(", "));
  const [url, setUrl] = useState(initial?.url ?? "");

  return (
    <form
      className="my-4 space-y-3 border-l-2 border-[var(--color-accent)] pl-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          name: name.trim(),
          description: description.trim() || null,
          technologies: csvToArray(technologies),
          url: url.trim() || null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL_CLASS}>Project name</label>
          <input required className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>URL</label>
          <input className={INPUT_CLASS} value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
      </div>
      <div>
        <label className={LABEL_CLASS}>Description</label>
        <textarea rows={2} className={TEXTAREA_CLASS} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <label className={LABEL_CLASS}>Technologies (comma-separated)</label>
        <input className={INPUT_CLASS} value={technologies} onChange={(e) => setTechnologies(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY_BTN}>{saving ? "Saving" : "Save entry"}</button>
        <button type="button" onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
      </div>
    </form>
  );
}

function SkillForm({
  saving,
  onSubmit,
  onCancel,
}: {
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<SkillCategory>("technical");

  return (
    <form
      className="my-4 flex flex-wrap items-end gap-3 border-l-2 border-[var(--color-accent)] pl-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ name: name.trim(), category });
      }}
    >
      <div className="min-w-[200px] flex-1">
        <label className={LABEL_CLASS}>Skill</label>
        <input required className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="w-[150px]">
        <label className={LABEL_CLASS}>Category</label>
        <select
          className={INPUT_CLASS}
          value={category}
          onChange={(e) => setCategory(e.target.value as SkillCategory)}
        >
          <option value="technical">technical</option>
          <option value="tool">tool</option>
          <option value="soft">soft</option>
          <option value="language">language</option>
        </select>
      </div>
      <button type="submit" disabled={saving} className={PRIMARY_BTN}>{saving ? "Saving" : "Save"}</button>
      <button type="button" onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
    </form>
  );
}

function CertificationForm({
  saving,
  onSubmit,
  onCancel,
}: {
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [issueDate, setIssueDate] = useState("");

  return (
    <form
      className="my-4 space-y-3 border-l-2 border-[var(--color-accent)] pl-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          name: name.trim(),
          issuer: issuer.trim() || null,
          issue_date: issueDate.trim() || null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={LABEL_CLASS}>Name</label>
          <input required className={INPUT_CLASS} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Issuer</label>
          <input className={INPUT_CLASS} value={issuer} onChange={(e) => setIssuer(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Issue date</label>
          <input className={INPUT_CLASS} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY_BTN}>{saving ? "Saving" : "Save"}</button>
        <button type="button" onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
      </div>
    </form>
  );
}

function AchievementForm({
  saving,
  onSubmit,
  onCancel,
}: {
  saving: boolean;
  onSubmit: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");

  return (
    <form
      className="my-4 space-y-3 border-l-2 border-[var(--color-accent)] pl-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          title: title.trim(),
          date: date.trim() || null,
          description: description.trim() || null,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={LABEL_CLASS}>Title</label>
          <input required className={INPUT_CLASS} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className={LABEL_CLASS}>Date</label>
          <input className={INPUT_CLASS} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div>
        <label className={LABEL_CLASS}>Description</label>
        <textarea rows={2} className={TEXTAREA_CLASS} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY_BTN}>{saving ? "Saving" : "Save"}</button>
        <button type="button" onClick={onCancel} className={SECONDARY_BTN}>Cancel</button>
      </div>
    </form>
  );
}

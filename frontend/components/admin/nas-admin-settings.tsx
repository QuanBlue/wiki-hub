"use client";

import { Check, HardDrive, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/lib/i18n/context";
import { nasApi, type NasSettings } from "@/lib/nas";

/**
 * Admin › Settings › NAS sharing. Rendered inside the instance settings
 * `<form>`, so it saves through its own button and keeps Enter from
 * submitting the outer form.
 */
export function NasAdminSettings() {
  const { t, apiErrorText } = useTranslation();
  const [saved, setSaved] = useState<NasSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [hosts, setHosts] = useState("");
  const [publicLinks, setPublicLinks] = useState(true);
  const [orgLinks, setOrgLinks] = useState(true);
  const [maxDays, setMaxDays] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function apply(settings: NasSettings) {
    setSaved(settings);
    setEnabled(settings.enabled);
    setHosts(settings.allowed_hosts.join("\n"));
    setPublicLinks(settings.public_links_enabled);
    setOrgLinks(settings.organization_links_enabled);
    setMaxDays(settings.max_public_link_days === null ? "" : String(settings.max_public_link_days));
  }

  useEffect(() => {
    nasApi
      .adminSettings()
      .then(apply)
      .catch((err: unknown) => setError(apiErrorText(err, "nas.admin.error")));
  }, [apiErrorText]);

  const hostList = hosts
    .split(/[\n,]/)
    .map((line) => line.trim())
    .filter(Boolean);
  const maxDaysValue = maxDays.trim() === "" ? null : Number(maxDays);
  const dirty =
    saved !== null &&
    (enabled !== saved.enabled ||
      hostList.join("\n") !== saved.allowed_hosts.join("\n") ||
      publicLinks !== saved.public_links_enabled ||
      orgLinks !== saved.organization_links_enabled ||
      maxDaysValue !== saved.max_public_link_days);

  async function save() {
    if (maxDaysValue !== null && (!Number.isInteger(maxDaysValue) || maxDaysValue < 1)) {
      setError(t("nas.admin.maxDaysHint"));
      return;
    }
    setPending(true);
    setError(null);
    try {
      apply(
        await nasApi.updateAdminSettings({
          enabled,
          allowed_hosts: hostList,
          public_links_enabled: publicLinks,
          organization_links_enabled: orgLinks,
          ...(maxDaysValue === null
            ? { clear_max_public_link_days: true }
            : { max_public_link_days: maxDaysValue }),
        }),
      );
      toast.success(t("nas.admin.saved"));
    } catch (err) {
      setError(apiErrorText(err, "nas.admin.error"));
    } finally {
      setPending(false);
    }
  }

  const blockEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (dirty) void save();
    }
  };

  return (
    <div>
      <div className="border-border bg-surface/98 sticky top-[calc(var(--wh-topbar-height)+var(--wh-banner-height,0px))] z-20 flex flex-wrap items-center justify-between gap-3 border-b py-3.5 backdrop-blur-md">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <HardDrive className="text-primary size-5 shrink-0" aria-hidden />
          <div className="min-w-0">
            <h3 className="text-foreground text-sm font-semibold sm:text-base">{t("nas.admin.title")}</h3>
            <p
              className="text-muted-foreground mt-0.5 hidden truncate text-xs sm:block"
              title={t("nas.admin.description")}
            >
              {t("nas.admin.description")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            disabled={pending || !dirty}
            onClick={() => {
              if (saved) apply(saved);
              setError(null);
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {t("nas.admin.discard")}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="h-8 gap-1.5 text-xs font-semibold shadow-xs"
            disabled={pending || !dirty}
            onClick={() => void save()}
          >
            {pending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                {t("nas.admin.saving")}
              </>
            ) : (
              <>
                <Check className="size-3.5" aria-hidden />
                {t("nas.admin.save")}
              </>
            )}
          </Button>
        </div>
      </div>

      {saved === null && !error ? (
        <p className="text-muted-foreground flex items-center gap-2 pt-6 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t("nas.loading")}
        </p>
      ) : null}

      {saved ? (
        <div className="space-y-5 pt-6">
          <SwitchRow
            id="nas-admin-enabled"
            title={t("nas.admin.enabled")}
            hint={t("nas.admin.enabledHint")}
            checked={enabled}
            onChange={setEnabled}
          />

          <div className="border-border space-y-2 rounded-xl border p-4">
            <Label htmlFor="nas-admin-hosts" className="text-sm font-semibold">
              {t("nas.admin.allowedHosts")}
            </Label>
            <p className="text-muted-foreground text-xs">{t("nas.admin.allowedHostsHint")}</p>
            <Textarea
              id="nas-admin-hosts"
              value={hosts}
              onChange={(event) => setHosts(event.target.value)}
              rows={5}
              spellCheck={false}
              placeholder={"192.168.1.0/24\nnas.local"}
              className="font-mono text-xs"
            />
            {enabled && hostList.length === 0 ? (
              <p className="text-warning text-xs">{t("nas.admin.allowedHostsEmpty")}</p>
            ) : null}
          </div>

          <SwitchRow
            id="nas-admin-org"
            title={t("nas.admin.orgLinks")}
            hint={t("nas.admin.orgLinksHint")}
            checked={orgLinks}
            onChange={setOrgLinks}
          />
          <SwitchRow
            id="nas-admin-public"
            title={t("nas.admin.publicLinks")}
            hint={t("nas.admin.publicLinksHint")}
            checked={publicLinks}
            onChange={setPublicLinks}
          >
            {publicLinks ? (
              <div className="mt-3 max-w-xs space-y-1.5">
                <Label htmlFor="nas-admin-max-days">{t("nas.admin.maxDays")}</Label>
                <Input
                  id="nas-admin-max-days"
                  type="number"
                  min={1}
                  max={365}
                  inputMode="numeric"
                  value={maxDays}
                  onChange={(event) => setMaxDays(event.target.value)}
                  onKeyDown={blockEnter}
                />
                <p className="text-muted-foreground text-xs">{t("nas.admin.maxDaysHint")}</p>
              </div>
            ) : null}
          </SwitchRow>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="border-danger/30 bg-danger-bg text-danger mt-4 rounded-lg border px-4 py-2.5 text-xs font-medium"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

function SwitchRow({
  id,
  title,
  hint,
  checked,
  onChange,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="border-border rounded-xl border p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id={id} className="text-sm font-semibold">
            {title}
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs">{hint}</p>
        </div>
        <Switch aria-labelledby={id} checked={checked} onCheckedChange={onChange} />
      </div>
      {children}
    </div>
  );
}

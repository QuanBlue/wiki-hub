{{/*
Expand the name of the chart.
*/}}
{{- define "wiki-hub.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "wiki-hub.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "wiki-hub.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "wiki-hub.labels" -}}
helm.sh/chart: {{ include "wiki-hub.chart" . }}
{{ include "wiki-hub.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "wiki-hub.selectorLabels" -}}
app.kubernetes.io/name: {{ include "wiki-hub.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Component labels
*/}}
{{- define "wiki-hub.componentLabels" -}}
{{ include "wiki-hub.labels" . }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "wiki-hub.componentSelectorLabels" -}}
{{ include "wiki-hub.selectorLabels" . }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{/*
Shared image tag
*/}}
{{- define "wiki-hub.imageTag" -}}
{{- default .Chart.AppVersion .Values.image.tag }}
{{- end }}

{{/*
Secret name
*/}}
{{- define "wiki-hub.secretName" -}}
{{- if .Values.auth.existingSecret }}
{{- .Values.auth.existingSecret }}
{{- else }}
{{- printf "%s-secrets" (include "wiki-hub.fullname" .) }}
{{- end }}
{{- end }}

{{/*
Backups PVC name
*/}}
{{- define "wiki-hub.backupsClaimName" -}}
{{- if .Values.backups.persistence.existingClaim }}
{{- .Values.backups.persistence.existingClaim }}
{{- else }}
{{- printf "%s-backups" (include "wiki-hub.fullname" .) }}
{{- end }}
{{- end }}

{{/*
Public URL and CORS origins
*/}}
{{- define "wiki-hub.publicUrl" -}}
{{- if .Values.config.publicUrl -}}
{{- .Values.config.publicUrl -}}
{{- else if .Values.ingress.enabled -}}
{{- $scheme := ternary "https" "http" .Values.ingress.tls.enabled -}}
{{- printf "%s://%s" $scheme .Values.ingress.host -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.corsOrigins" -}}
{{- if and .Values.ingress.enabled (eq .Values.config.corsOrigins "http://localhost:3000") -}}
{{- $scheme := ternary "https" "http" .Values.ingress.tls.enabled -}}
{{- printf "%s://%s" $scheme .Values.ingress.host -}}
{{- else -}}
{{- .Values.config.corsOrigins -}}
{{- end -}}
{{- end }}

{{/*
PostgreSQL connection helpers
*/}}
{{- define "wiki-hub.postgresHost" -}}
{{- if .Values.postgres.enabled -}}
{{- printf "%s-postgres" (include "wiki-hub.fullname" .) -}}
{{- else -}}
{{- required "externalDatabase.host is required when postgres.enabled=false" .Values.externalDatabase.host -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.postgresPort" -}}
{{- if .Values.postgres.enabled -}}
5432
{{- else -}}
{{- .Values.externalDatabase.port | default 5432 -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.postgresUser" -}}
{{- if .Values.postgres.enabled -}}
{{- .Values.postgres.auth.user -}}
{{- else -}}
{{- .Values.externalDatabase.user -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.postgresDatabase" -}}
{{- if .Values.postgres.enabled -}}
{{- .Values.postgres.auth.database -}}
{{- else -}}
{{- .Values.externalDatabase.database -}}
{{- end -}}
{{- end }}

{{/*
Redis connection helper
*/}}
{{- define "wiki-hub.redisUrl" -}}
{{- if .Values.redis.enabled -}}
{{- printf "redis://%s-redis:6379/0" (include "wiki-hub.fullname" .) -}}
{{- else -}}
{{- required "externalRedis.url is required when redis.enabled=false" .Values.externalRedis.url -}}
{{- end -}}
{{- end }}

{{/*
Object storage helpers
*/}}
{{- define "wiki-hub.s3EndpointUrl" -}}
{{- if .Values.minio.enabled -}}
{{- printf "http://%s-minio:9000" (include "wiki-hub.fullname" .) -}}
{{- else -}}
{{- .Values.externalS3.endpointUrl -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.s3Region" -}}
{{- if .Values.minio.enabled -}}
us-east-1
{{- else -}}
{{- .Values.externalS3.region | default "us-east-1" -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.s3Bucket" -}}
{{- if .Values.minio.enabled -}}
{{- .Values.minio.bucket -}}
{{- else -}}
{{- required "externalS3.bucket is required when minio.enabled=false" .Values.externalS3.bucket -}}
{{- end -}}
{{- end }}

{{- define "wiki-hub.s3UsePathStyle" -}}
{{- if .Values.minio.enabled -}}
true
{{- else -}}
{{- .Values.externalS3.usePathStyle -}}
{{- end -}}
{{- end }}

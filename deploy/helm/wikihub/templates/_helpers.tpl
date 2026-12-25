{{/*
Expand the name of the chart.
*/}}
{{- define "wikihub.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "wikihub.fullname" -}}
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
{{- define "wikihub.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "wikihub.labels" -}}
helm.sh/chart: {{ include "wikihub.chart" . }}
{{ include "wikihub.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "wikihub.selectorLabels" -}}
app.kubernetes.io/name: {{ include "wikihub.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Component labels
*/}}
{{- define "wikihub.componentLabels" -}}
{{ include "wikihub.labels" . }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "wikihub.componentSelectorLabels" -}}
{{ include "wikihub.selectorLabels" . }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{/*
Shared image tag
*/}}
{{- define "wikihub.imageTag" -}}
{{- default .Chart.AppVersion .Values.image.tag }}
{{- end }}

{{/*
Secret name
*/}}
{{- define "wikihub.secretName" -}}
{{- if .Values.auth.existingSecret }}
{{- .Values.auth.existingSecret }}
{{- else }}
{{- printf "%s-secrets" (include "wikihub.fullname" .) }}
{{- end }}
{{- end }}

{{/*
Backups PVC name
*/}}
{{- define "wikihub.backupsClaimName" -}}
{{- if .Values.backups.persistence.existingClaim }}
{{- .Values.backups.persistence.existingClaim }}
{{- else }}
{{- printf "%s-backups" (include "wikihub.fullname" .) }}
{{- end }}
{{- end }}

{{/*
Public URL and CORS origins
*/}}
{{- define "wikihub.publicUrl" -}}
{{- if .Values.config.publicUrl -}}
{{- .Values.config.publicUrl -}}
{{- else if .Values.ingress.enabled -}}
{{- $scheme := ternary "https" "http" .Values.ingress.tls.enabled -}}
{{- printf "%s://%s" $scheme .Values.ingress.host -}}
{{- end -}}
{{- end }}

{{- define "wikihub.corsOrigins" -}}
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
{{- define "wikihub.postgresHost" -}}
{{- if .Values.postgres.enabled -}}
{{- printf "%s-postgres" (include "wikihub.fullname" .) -}}
{{- else -}}
{{- required "externalDatabase.host is required when postgres.enabled=false" .Values.externalDatabase.host -}}
{{- end -}}
{{- end }}

{{- define "wikihub.postgresPort" -}}
{{- if .Values.postgres.enabled -}}
5432
{{- else -}}
{{- .Values.externalDatabase.port | default 5432 -}}
{{- end -}}
{{- end }}

{{- define "wikihub.postgresUser" -}}
{{- if .Values.postgres.enabled -}}
{{- .Values.postgres.auth.user -}}
{{- else -}}
{{- .Values.externalDatabase.user -}}
{{- end -}}
{{- end }}

{{- define "wikihub.postgresDatabase" -}}
{{- if .Values.postgres.enabled -}}
{{- .Values.postgres.auth.database -}}
{{- else -}}
{{- .Values.externalDatabase.database -}}
{{- end -}}
{{- end }}

{{/*
Redis connection helper
*/}}
{{- define "wikihub.redisUrl" -}}
{{- if .Values.redis.enabled -}}
{{- printf "redis://%s-redis:6379/0" (include "wikihub.fullname" .) -}}
{{- else -}}
{{- required "externalRedis.url is required when redis.enabled=false" .Values.externalRedis.url -}}
{{- end -}}
{{- end }}

{{/*
Object storage helpers
*/}}
{{- define "wikihub.s3EndpointUrl" -}}
{{- if .Values.minio.enabled -}}
{{- printf "http://%s-minio:9000" (include "wikihub.fullname" .) -}}
{{- else -}}
{{- .Values.externalS3.endpointUrl -}}
{{- end -}}
{{- end }}

{{- define "wikihub.s3Region" -}}
{{- if .Values.minio.enabled -}}
us-east-1
{{- else -}}
{{- .Values.externalS3.region | default "us-east-1" -}}
{{- end -}}
{{- end }}

{{- define "wikihub.s3Bucket" -}}
{{- if .Values.minio.enabled -}}
{{- .Values.minio.bucket -}}
{{- else -}}
{{- required "externalS3.bucket is required when minio.enabled=false" .Values.externalS3.bucket -}}
{{- end -}}
{{- end }}

{{- define "wikihub.s3UsePathStyle" -}}
{{- if .Values.minio.enabled -}}
true
{{- else -}}
{{- .Values.externalS3.usePathStyle -}}
{{- end -}}
{{- end }}

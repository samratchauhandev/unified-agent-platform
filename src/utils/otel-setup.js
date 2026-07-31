import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import * as resourcePkg from '@opentelemetry/resources';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';
import { logger } from './logger.js';

const Resource = resourcePkg.Resource;

export function initializeOpenTelemetry() {
  try {
    const resource = new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: 'unified-agent-platform',
      [SemanticResourceAttributes.SERVICE_VERSION]: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
    });

  const traceExporter = new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318/v1/traces',
  });

  const metricExporter = new OTLPMetricExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318/v1/metrics',
  });

  const metricReader = new PeriodicExportingMetricReader({
    exporter: metricExporter,
    intervalMillis: 10000,
  });

  const sdk = new NodeSDK({
    resource,
    traceExporter,
    metricReader,
    instrumentations: [getNodeAutoInstrumentations()],
  });

    sdk.start();

    logger.info('OpenTelemetry SDK initialized');

    process.on('SIGTERM', () => {
      sdk.shutdown()
        .then(() => logger.info('OpenTelemetry SDK shut down gracefully'))
        .catch((err) => logger.error('Error shutting down OpenTelemetry SDK', { error: err.message }));
    });

    return sdk;
  } catch (error) {
    logger.error('Failed to initialize OpenTelemetry SDK', { error: error.message });
    return null;
  }
}

import { createMockProviderServer } from './mock-provider-server';
import { TelemetryGenerator } from './telemetry-generator';

async function bootstrap() {
  console.log('========================================================');
  console.log('   Starting FleetCommand Telemetry & Telecom Simulator  ');
  console.log('========================================================');

  // 1. Start mock provider server on port 3001
  createMockProviderServer(3001);

  // 2. Start telemetry stream publisher
  const generator = new TelemetryGenerator(process.env.REDIS_URL || 'redis://localhost:6379');
  await generator.init(200);
  generator.start(2000); // 2000ms tick interval

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('Stopping simulator...');
    generator.stop();
    process.exit(0);
  });
}

bootstrap().catch(console.error);

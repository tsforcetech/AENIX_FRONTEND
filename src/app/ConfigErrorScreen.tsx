import { Logo } from '@/shared/ui/Logo';
import { StatusMessage } from '@/shared/ui/StatusMessage';

/** Shown when the deployment's runtime configuration is missing or invalid. Fails visibly. */
export function ConfigErrorScreen({ message }: { message: string }) {
  return (
    <main id="main-content" className="mx-auto max-w-xl px-4 py-16">
      <Logo height={36} />
      <h1 className="mt-8 text-[24px] font-semibold">AENIX cannot start</h1>
      <div className="mt-4">
        <StatusMessage
          kind="error"
          title="Runtime configuration problem"
          description={`${message} Ask your administrator to check config.json for this deployment.`}
        />
      </div>
    </main>
  );
}

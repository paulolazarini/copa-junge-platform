import { SupportForm } from "@/components/support/SupportForm";

export const metadata = { title: "Suporte · Copa Junge" };

// CJ-010: React (sem LegacyMount). Escrita: Edge Function support-ticket + bucket support-evidence, iguais ao legado.
export default function Page() {
  return (
    <div className="shell flex max-w-[760px] flex-col gap-6 py-6 lg:py-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[32px] leading-9 text-white sm:text-[40px] sm:leading-[44px]">Suporte</h1>
        <p className="text-[15px] text-[#9CA3AF]">Conte o que aconteceu no portal. Uma captura de tela ou gravação curta ajuda a gente a investigar.</p>
      </header>
      <SupportForm />
    </div>
  );
}

import SupportButton from '@/components/SupportButton';

const CONTACT_EMAIL = 'ucp@syncloudconnect.com';

export default function Contact() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-6 md:py-12">
      <h1 className="text-2xl md:text-4xl font-bold text-foreground mb-4">Contact us</h1>
      <p className="text-base text-muted-foreground leading-relaxed">
        Press Support to tell us what happened. It opens the Omega UI help desk, and your message goes to a person.
      </p>
      <SupportButton className="mt-4 w-full sm:w-auto min-h-[48px]" />
      <p className="mt-6 text-base text-muted-foreground">
        You can also write to{' '}
        <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-brand hover:underline break-all">{CONTACT_EMAIL}</a>.
        We usually answer within 1 to 2 business days.
      </p>
    </div>
  );
}

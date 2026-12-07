/**
 * Apps That Matter product updates, shared with the signup on www.appsthatmatter.uk so both feed one list.
 * Only what the user types into the form is sent; never document content.
 */
export const subscriptionEndpoint = 'https://formspree.io/f/mvkrprkl';
export const newsletterUrl = 'https://appsthatmatter.substack.com/subscribe';
export const atmPrivacyUrl = 'https://www.appsthatmatter.uk/privacy/';

/** Product names as the Apps That Matter site lists them, so submissions group with the site's own. */
export const subscriptionProducts = ['OpenMarkdown', 'All products'] as const;

export type SubscriptionDetails = { email: string; name?: string; product?: string };

/** Posts one signup to the product-updates list. Throws an Error with a message for the user when it fails. */
export async function submitSubscription(details: SubscriptionDetails): Promise<void> {
  const email = details.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  const body = new FormData();
  body.set('email', email);
  const name = details.name?.trim();
  if (name) body.set('name', name);
  // The field name matches the Apps That Matter site's form, so Formspree files both in one column.
  body.set('product interested in', details.product || subscriptionProducts[0]);
  body.set('source', 'openMarkdown');
  let response: Response;
  try {
    response = await fetch(subscriptionEndpoint, { method: 'POST', headers: { Accept: 'application/json' }, body });
  } catch {
    throw new Error('We couldn’t reach the subscription service. Check your connection and try again.');
  }
  if (!response.ok) throw new Error('We couldn’t save your subscription. Please try again.');
}

// Example disclosure snapshots for selected disclaimer_variant values; not approved or exhaustive.
// Source: https://docs.stripe.com/capital/marketing (read December 24, 2026). Check for changes before you launch.
// Germany and France need the text in English and in the local language. Canada needs two texts.
export const DISCLAIMERS_CHECKED = '2026-12-24';

const US = 'Stripe Capital offers financing types that include loans and merchant cash advances. All financing applications are subject to review prior to approval. In the US, Stripe Capital loans are issued by Celtic Bank or Lead Bank, and YouLend provides Stripe Capital merchant cash advances. Stripe Capital loans have a minimum amount due each payment period. If the amount that you pay through sales doesn’t meet the minimum required, your bank account will be automatically debited the remaining amount at the end of the period.';

export const DISCLAIMERS = {
  celtic_us_loan: [US],
  youlend_us_mca: [US],
  youlend_de_financing: [
    'All financing requests are subject to final review before approval. Financing is provided in cooperation with YouLend GmbH and its affiliates. Technical support and customer management provided by YouLend GmbH. Stripe Technology Europe Limited acts as an intermediary and technology provider. Stripe Technology Europe Limited holds a license for loan brokerage pursuant to Sect. 34c para. 1 sentence 1 no. 2 of the German Trade Ordinance. Competent Supervisory Authority: Industrie- und Handelskammer für München und Oberbayern, 80333 München. https://www.ihk-muenchen.de/de/',
    'Alle Finanzierungsanfragen unterliegen einer abschließenden Prüfung vor der Genehmigung. Die Finanzierung erfolgt in Zusammenarbeit mit der YouLend GmbH und ihren verbundenen Unternehmen. Technischer Support und Kundenbetreuung werden durch die YouLend GmbH bereitgestellt. Die Stripe Technology Europe Limited tritt als Vermittler und Technologieanbieter auf. Stripe Technology Europe Limited verfügt über eine Erlaubnis zur Darlehensvermittlung nach § 34c Abs. 1 S. 1 Nr. 2 Gewerbeordnung (GewO). Zuständige Aufsichtsbehörde: Industrie- und Handelskammer für München und Oberbayern, 80333 München. https://www.ihk-muenchen.de/de/',
  ],
  youlend_fr_financing: [
    'All financing requests are subject to final review prior to approval. Financing is provided in co-operation with YouLend SAS and its affiliates. Technical support and customer management provided by YouLend SAS. YouLend SAS is registered in the Single Register of Insurance, Banking, and Finance Intermediaries (ORIAS, https://www.orias.fr/) under the registration number N 21001409 as an Intermediary in Banking Operations and Payment Services (MOBSPL). YouLend SAS’s registered office is located at the SNCF station, 14 rue de Dunkerque, 75010, Paris.',
    'Toutes les demandes de financement font l’objet d’un examen final avant approbation. Le financement est fourni en coopération avec YouLend SAS et ses sociétés affiliées. L’assistance technique et la gestion client sont assurées par YouLend SAS. YouLend SAS est immatriculée à l’organisme pour le registre unique des intermédiaires en assurance, banque et finance (ORIAS, https://www.orias.fr/) sous le numéro d’immatriculation N 21001409 en tant qu’intermédiaire en opérations bancaires et services de paiement (MOBSPL). Le siège social de YouLend SAS est situé à la gare SNCF, 14 rue de Dunkerque, 75010, Paris.',
  ],
  youlend_uk_mca: ['All financing applications are subject to review prior to approval. In the UK, Stripe Capital loans and merchant cash advances are provided by YouLend.'],
  fundbox_au_financing: ['Financing is provided by Fundbox, an external finance provider, with payments facilitated by Stripe. Funding amounts, rates, and terms are based on review and approval of a completed application, and are subject to change. In some cases, Fundbox requires additional documentation.'],
  fundbox_ca_financing: [
    'Financing is provided by Fundbox, an external third-party provider, with payments facilitated by Stripe. Funding amounts, rates, and terms are based on review and approval of a completed application, and are subject to change. In some cases, Fundbox requires additional documentation. Stripe receives a fee from Fundbox in connection with financing provided through this program.',
    'Stripe Capital loans have a minimum amount due each payment period. If the amount that you pay through sales doesn’t meet the minimum required, your bank account will be automatically debited the remaining amount at the end of the period.',
  ],
};

/** The disclaimer text for an offer, or null. Never show an offer when this is null. */
export function disclaimerFor(offer) {
  const texts = DISCLAIMERS[offer?.disclaimer_variant];
  return texts ? texts.join('\n\n') : null;
}

/**
 * Who a customer writes to about their financing. The example routing is simplified; verify actual support and complaint channels before adapting.
 * In Canada, questions about eligibility or a missed minimum go to stripe-capital-ca@fundbox.com instead.
 * Source: https://docs.stripe.com/capital/servicing
 */
export const COMPLAINTS = 'capital-support@stripe.com';
export const supportFor = offer => /_(de|fr)_/.test(offer?.disclaimer_variant ?? '') ? 'stripe-assistance@youlend.com' : COMPLAINTS;

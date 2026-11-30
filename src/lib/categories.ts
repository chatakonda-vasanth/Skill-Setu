export const SERVICE_CATEGORIES = ['Plumbing', 'Electrical', 'AC repair', 'Carpentry', 'Painting', 'Appliance repair'] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

const aliases: Record<string, ServiceCategory> = {
  plumbing: 'Plumbing', plumber: 'Plumbing',
  electrical: 'Electrical', electrician: 'Electrical',
  'ac repair': 'AC repair', 'air conditioning': 'AC repair', hvac: 'AC repair',
  carpentry: 'Carpentry', carpenter: 'Carpentry',
  painting: 'Painting', painter: 'Painting',
  'appliance repair': 'Appliance repair', appliance: 'Appliance repair', 'appliance technician': 'Appliance repair',
};

export function parseServiceCategory(value: unknown): ServiceCategory | null {
  if (typeof value !== 'string') return null;
  return aliases[value.trim().toLocaleLowerCase()] ?? null;
}

export function isServiceCategory(value: unknown): value is ServiceCategory {
  return typeof value === 'string' && (SERVICE_CATEGORIES as readonly string[]).includes(value);
}

export function categoryForWorkerTrade(value: string): ServiceCategory | null {
  return parseServiceCategory(value);
}

export function categoryKeywords(category: ServiceCategory): string[] {
  switch (category) {
    case 'Plumbing': return ['tap', 'leak', 'water', 'pipe', 'toilet', 'sink', 'नल', 'पानी', 'पाइप', 'నీరు', 'కుళాయి', 'లీక్'];
    case 'Electrical': return ['switch', 'wire', 'socket', 'power', 'current', 'spark', 'electric', 'करंट', 'बिजली', 'स्विच', 'విద్యుత్', 'వైర్'];
    case 'AC repair': return ['air conditioner', 'air conditioning', 'ac', 'cooling', 'refrigerant', 'ఎసి', 'ఏసీ', 'एसी'];
    case 'Carpentry': return ['door', 'wood', 'cupboard', 'hinge', 'furniture', 'दरवाज़ा', 'लकड़ी', 'తలుపు', 'చెక్క'];
    case 'Painting': return ['paint', 'painting', 'wall color', 'repaint', 'పెయింట్', 'रंगाई', 'पेंट'];
    case 'Appliance repair': return ['fridge', 'washing machine', 'mixer', 'refrigerator', 'appliance', 'microwave', 'మిషన్', 'ఫ్రిజ్', 'వాషింగ్', 'मशीन', 'फ्रिज'];
  }
}

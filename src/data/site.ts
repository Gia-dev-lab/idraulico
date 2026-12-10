import configuration from './site.json';
import type { BusinessHour } from '../utils/business-hours';

export interface SiteConfiguration {
  name: string;
  legalName: string;
  owner: string;
  slogan: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  googleReviewsUrl: string;
  hours: BusinessHour[];
  metrics: {
    experienceYears: number | null;
    interventions: number | null;
    googleRating: number | null;
  };
}

const site: SiteConfiguration = configuration;

export default site;

import reviewEntries from './reviews.json';

export interface Review {
  author: string;
  body: string;
  rating: number;
  date?: string;
}

const reviews: Review[] = reviewEntries;

export default reviews;

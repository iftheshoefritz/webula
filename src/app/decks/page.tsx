import { Suspense } from 'react';
import DeckBuilderClient from '../../components/DeckBuilderClient';

// The deck builder fetches the card data on the client (#2253): the HTML carries no copy of it.
export default function Home() {
  return (
    <Suspense>
      <DeckBuilderClient />
    </Suspense>
  );
}

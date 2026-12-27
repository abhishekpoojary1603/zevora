import { Link } from 'react-router-dom';
import { ArrowLeft, HeartCrack } from 'lucide-react';
import { CustomerLayout } from '../components/layout/CustomerLayout';

export default function NotFoundPage() {
  return (
    <CustomerLayout>
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-blush text-wine">
          <HeartCrack className="h-9 w-9" />
        </div>
        <p className="mt-6 font-display text-6xl font-bold text-wine/90">404</p>
        <h1 className="mt-2 font-display text-2xl font-bold text-wine">
          This petal drifted away
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          The page you are looking for does not exist or may have moved.
        </p>
        <Link to="/collections" className="btn-primary mt-7">
          <ArrowLeft className="h-4 w-4" />
          Back to Collections
        </Link>
      </div>
    </CustomerLayout>
  );
}

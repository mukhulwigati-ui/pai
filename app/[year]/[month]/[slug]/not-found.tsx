import Link from 'next/link';

import Header from '../../../../components/Header';
import Footer from '../../../../components/Footer';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <div className="mx-auto max-w-[1000px] px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-gray-900">
          Artikel tidak ditemukan
        </h1>

        <Link
          href="/"
          className="mt-5 inline-block font-semibold text-[#087F8C] hover:underline"
        >
          Kembali ke Beranda
        </Link>
      </div>

      <Footer />
    </div>
  );
}

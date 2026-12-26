export function Footer({ compact = false }) {
  return (
    <footer className={compact ? 'border-t border-gray-200 py-4' : 'border-t border-gray-200 py-8'}>
      <div className="mx-auto max-w-7xl px-4 text-center text-sm text-gray-500">
        © {new Date().getFullYear()} Yaadon Ka Safar
      </div>
    </footer>
  );
}

export default Footer;
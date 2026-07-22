const config = {
  plugins: {
    // Tailwind CSS v4 ships its own PostCSS plugin; autoprefixing and CSS
    // imports are handled internally, so no separate autoprefixer is needed.
    '@tailwindcss/postcss': {},
  },
};

export default config;

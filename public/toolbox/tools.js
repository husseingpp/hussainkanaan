// The list of tools on the home screen. To add one: make tools/<id>/index.html, then add an entry here.
//   private: true  -> needs login (the page must also call requireLogin, see tools/monitor)
//   soon: true     -> the tile says it is not ready yet
export const tools = [
  { id: 'party', name: 'Party Box', about: 'Shared photo album for a party', icon: 'photos',
    href: 'https://husseingpp.github.io/hussainkanaan/party/' },
  { id: 'monitor', name: 'Monitor', about: 'Laptop, network and data use', icon: 'pulse',
    href: 'tools/monitor/', private: true },
  { id: 'expenses', name: 'Money', about: 'Spending, income, accounts and budgets', icon: 'wallet',
    href: 'tools/expenses/', private: true },
  { id: 'kitchen', name: 'Kitchen', about: 'What to cook and the shared shopping list', icon: 'pot',
    href: '../kitchen/', private: true },
];

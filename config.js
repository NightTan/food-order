// One entry per branch. Each branch has its own Supabase project, so menus, orders, tables and staff are fully separate.
// supabaseAnonKey is public by design (security comes from the database rules), so it is fine to put here.
window.BRANCHES = {
  banchang: {
    shopName: 'อึนซัง สาขาบ้านฉาง', branch: 'สาขาบ้านฉาง',
    supabaseUrl: 'https://tdnypsqeigcstxmtshjk.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRkbnlwc3FlaWdjc3R4bXRzaGprIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3NzA3MzgsImV4cCI6MjExMzM0NjczOH0.7zvcr7WkbKCPkTFD7MZ5VE40Y3vnqi_rV3F-v4BEiFs',
    promptpay: '0000000000'
  },
  nikom: {
    shopName: 'อึนซัง สาขานิคมพัฒนา', branch: 'สาขานิคมพัฒนา',
    supabaseUrl: 'https://pvqamcpshnxdxvxnmtmk.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB2cWFtY3BzaG54ZHh2eG5tdG1rIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3NzEzNDAsImV4cCI6MjExMzM0NzM0MH0.Da0Ws_g7poD8XSdHw9VaPOhMMokECSmvxBhxPxXFxUk',
    promptpay: '0000000000'
  }
};
// the branch comes from ?b= in the link; table QRs made before branches existed have no b and belong to บ้านฉาง
{
  const b = new URLSearchParams(location.search).get('b');
  window.BRANCH = Object.hasOwn(BRANCHES, b || '') ? b : null;
  window.CONFIG = BRANCHES[BRANCH || 'banchang'];
}

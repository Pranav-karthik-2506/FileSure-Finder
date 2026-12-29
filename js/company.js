const params = new URLSearchParams(window.location.search);
const cin = params.get('cin');
const profile = document.getElementById('company-profile');
const error = document.getElementById('company-error');
const loading = document.getElementById('company-loading');
const capital = value => `₹${Number(value || 0).toLocaleString('en-IN')}`;

fetch('data/companies.json')
  .then(response => { if (!response.ok) throw new Error('Dataset unavailable'); return response.json(); })
  .then(companies => {
    const company = companies.find(item => item.company_number === cin);
    if (!company) throw new Error('Company not found. Return to the directory and choose a company record.');
    document.title = `${company.name} | FileSure Finder`;
    document.getElementById('company-name').textContent = company.name;
    document.getElementById('company-overview-name').textContent = company.name;
    document.getElementById('company-avatar').textContent = company.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    document.getElementById('company-number').textContent = company.company_number;
    document.getElementById('registration-cin').textContent = company.company_number;
    document.getElementById('company-status').textContent = company.status;
    document.getElementById('company-status').classList.add('company-status', `status-${company.status.toLowerCase().replace(/[^a-z]+/g, '-')}`);
    document.getElementById('overview-status').textContent = company.status;
    document.getElementById('company-state').textContent = company.state;
    document.getElementById('company-date').textContent = company.incorporated;
    document.getElementById('company-type').textContent = /\bLLP\b/i.test(company.name) ? 'LLP' : /\bPrivate Limited\b/i.test(company.name) ? 'Private company' : 'Public company';
    document.getElementById('company-capital').textContent = capital(company.paid_up_capital_inr);
    document.getElementById('company-old-name').textContent = company.old_name || 'None recorded';
    profile.hidden = false;
    loading.hidden = true;
    const sections = [['overview','Overview','⌂'],['registration','Registration','▣'],['people','People','♙'],['public-documents','Public Documents','▤'],['financials','Financials','▥'],['funding','Funding','◇'],['charges','Charges','⬡'],['annual-return','Annual Return','◷'],['annual-filings','Annual Filings','◴'],['gst-registrations','GST Registrations','▧'],['epfo','EPFO','♧'],['related-companies','Related Companies','↗']];
    const nav = document.getElementById('profile-nav');
    sections.forEach(([id,label,icon], index) => {
      const link = document.createElement('a'); link.href = `#${id}`; link.dataset.section = id; link.setAttribute('aria-current', index === 0 ? 'location' : 'false');
      const mark = document.createElement('span'); mark.setAttribute('aria-hidden','true'); mark.textContent = icon;
      link.append(mark, document.createTextNode(label)); nav.append(link);
    });
    const active = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      nav.querySelectorAll('a').forEach(link => link.setAttribute('aria-current', link.dataset.section === entry.target.id ? 'location' : 'false'));
    }), { rootMargin: '-20% 0px -65% 0px' });
    sections.forEach(([id]) => active.observe(document.getElementById(id)));
    document.getElementById('copy-cin').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(company.company_number); document.getElementById('copy-feedback').textContent = 'Copied'; }
      catch { document.getElementById('copy-feedback').textContent = 'Copy unavailable in this browser'; }
    });
    const navToggle = document.createElement('button'); navToggle.className = 'profile-nav-toggle'; navToggle.type = 'button'; navToggle.textContent = 'Company sections'; navToggle.setAttribute('aria-expanded','false'); navToggle.setAttribute('aria-controls','profile-nav'); nav.before(navToggle);
    navToggle.addEventListener('click', () => { const open = navToggle.getAttribute('aria-expanded') !== 'true'; navToggle.setAttribute('aria-expanded',String(open)); nav.classList.toggle('is-open',open); });
    nav.addEventListener('click', event => { if (event.target.closest('a')) { nav.classList.remove('is-open'); navToggle.setAttribute('aria-expanded','false'); } });
  })
  .catch(reason => {
    loading.hidden = true;
    error.textContent = reason.message;
    error.hidden = false;
  });

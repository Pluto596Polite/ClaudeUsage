// Shared by the website, the admin page and the server.
// Edit prices here. id = images/<id>.jpg, then name, category, price in rand, guide text.
(root => {
  const MENU = [
    ['wafer','Wafer Paper Cakes','Cakes',850,'Mini cake from R550, standard from R850+'],
    ['her','Cakes for Her','Cakes',700,'R450–800+ by size and design'],
    ['him','Cakes for Him','Cakes',700,'R450–800+ by size and design'],
    ['girls','Cakes for Girls','Cakes',750,'R450–800+ by size and design'],
    ['boys','Cakes for Boys','Cakes',750,'R450–750+ by size and design'],
    ['character','Character Cakes','Cakes',750,'R400–800+ by size and design'],
    ['half','Half Birthday Cakes','Cakes',450,'R400–500 depending on details'],
    ['tiered','Tiered Cakes','Occasions',2000,'From R1500+ by design and tiers'],
    ['bridal','Bridal Shower Cakes','Occasions',650,'Varies by size and design'],
    ['baby','Baby Shower Cakes','Occasions',650,'R450–800+ by size and design'],
    ['baptism','Baptism, Communion & Confirmation Cakes','Occasions',750,'R450–800 by size and design'],
    ['grad','Grad Cakes','Occasions',650,'Varies by size and design'],
    ['bento','Bento Cakes','Bento boxes',250,'12cm cake with minimal toppings'],
    ['cup2','2 Cupcake Bento Box','Bento boxes',320,'12cm cake + 2 cupcakes, R300–320+'],
    ['cup5','5 Cupcake Bento Box','Bento boxes',400,'12cm cake + 5 cupcakes, R380–450+'],
    ['cup8','8 Cupcake Bento Box','Bento boxes',450,'12cm cake + 8 cupcakes, R420–450+'],
    ['gourmet','Gourmet Brownies','Brownies & desserts',350,'Caramel, Nutella and Lotus Biscoff base, with toppings'],
    ['mini','Mini Loaded Brownies','Brownies & desserts',15,'Mini chocolate brownies with a variety of toppings'],
    ['slab','Brownie Slab Cakes','Brownies & desserts',300,'Custom brownie cake'],
    ['stack','Brownie Stack Cakes','Brownies & desserts',550,'Priced by theme and special requests'],
    ['dessert','Dessert Cups','Brownies & desserts',25,'R18–35+ depending on size'],
    ['thanks','Brownie Thank You Gifts','Gifts',200,'Smaller gift of 4 brownies: R80'],
    ['gift','Gift Boxes','Gifts',500,'Custom boxes, R300–500+'],
  ].map(([id, name, cat, price, note]) => ({ id, name, cat, price, note }));
  const rand = n => 'R' + String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const api = { MENU, rand, esc };
  if (typeof module !== 'undefined') module.exports = api; else root.Shop = api;
})(globalThis);

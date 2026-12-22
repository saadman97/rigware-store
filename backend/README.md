# Set up the order backend

This takes about five minutes, once. Stay signed in to Google as **rigwarebd@gmail.com** the whole time.

1. Open [script.new](https://script.new). Name the project `RIGWARE store`.
2. Delete the code that's there, paste in everything from [Code.gs](Code.gs), and save.
3. Pick `setup` in the menu next to **Debug**, then press **Run**. Google asks for permission to use your Sheets and send email. It also warns that the app isn't verified, because it's your own script: choose **Advanced**, then **Go to RIGWARE store**.
4. The log at the bottom now shows your **admin password** and a link to your order sheet. Save the password somewhere private.
5. Press **Deploy**, then **New deployment**. Choose the type **Web app**, set **Execute as** to **Me** and **Who has access** to **Anyone**, and deploy.
6. Copy the web app address. It ends in `/exec`. Put it in `js/config.js` as `api`.
7. Open the admin portal, sign in, and set the price and delivery charges. The shop opens as soon as they're saved.

"Anyone" lets customers send orders. The sheet itself stays private, and the admin portal needs the password.

## Later

- **Change the password:** in the script, open **Project Settings**, then **Script Properties**, and edit `ADMIN_PASSWORD`. Use at least 12 characters. Everyone is signed out.
- **Update the code:** paste the new `Code.gs`, then **Deploy**, **Manage deployments**, edit, and choose **New version**. This keeps the same address. A new deployment would change it.
- **Edit the sheet by hand:** changing a status there works too. Don't rename, move or remove columns.

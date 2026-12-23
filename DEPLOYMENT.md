# Hosting, access and testing

Address: https://claude.ai/artifact/Vtp4bWqcC1SzZrwAvNHqKr

## How it is hosted

| Part | What is used |
|---|---|
| Hosting | A claude.ai artifact, served over HTTPS. No server to run |
| Sign-in | Each person's own Claude account. A free account is enough to accept an invitation |
| Permissions | Set in the artifact's Share menu |
| Database | Shared storage attached to the artifact, 100 MB limit. The current data uses about 2 MB per version |
| Write rule | Only the owner and Editors can write. The database enforces this, not only the screen |
| Backups | The last five uploads, restored from Data checks > Show saved versions |

The owner needs a paid Claude plan (Pro, Max, Ultra, Team or Enterprise) to invite people by email. If the owner moves to the Free plan, invitations usually stop working.

## Who can do what

| | Owner (you) | Rex, as Viewer |
|---|---|---|
| Open both pages, filter, search | Yes | Yes |
| Upload, restore, change review rules | Yes | No, and the buttons are hidden |
| Download exports | Yes | To be confirmed in step 8. If not, use Commenter: it adds downloads and comments, not uploads |

## Test before inviting Rex

1. Open the address. Check that Week 37 shows 115 and year to date shows 7,781.
2. Select **Upload data** and choose `TEST week 38.xlsx`. Check the preview shows Week 38 as new, then select **Update dashboard**.
3. Check that the dashboard moves to Week 38 with 2 records.
4. Open the address in another browser or device with your account. It should also show Week 38.
5. Open **Data checks**, then **Show saved versions**, and restore `Tiktok_Negative_Feedback_Report.xlsx`. Both browsers should return to Week 37 and 115.

## Invite Rex

6. Open the dashboard and select **Share**. Enter Rex's email address, select the Invite option, choose **Viewer**, then **Invite**. If Rex is in your Claude organisation, he is added directly.
7. Leave general access on "Only people invited". **Do not choose "Anyone with the link"**: anyone signed in with that link could read the customer records.
8. Ask Rex to open the email, select **View invitation**, sign in, and accept. Then check with him:
   - He sees Week 37 with 115 records.
   - There is no **Upload data** button.
   - Whether **Export** downloads a file.
9. Upload the next real report. Rex's open page should update by itself.
10. Open the address in a private window without signing in. It should not show any data.

## Security notes

- An invitation email works for whoever opens it first. Do not forward it. Check the names in the Share menu afterwards.
- A Viewer can read all records, and may be able to duplicate the artifact into their own account. Removing access does not delete that copy.
- To remove someone: Share, open their access level, Remove. It takes effect at once.
- Editors can upload and can also change the page and invite others. Give this only to people who need it.
- Keep the Excel files as the master copy.

## If Share says the version couldn't be reviewed

Claude reviews every saved version before it can be shared by invitation. The first versions of this dashboard were refused. They contained unused library code with a second HTML page inside it, which the review is known not to handle. That code has been removed, and `npm test` now checks the built page for it.

Reload the page and wait a few minutes after a new version before trying Share again.

## If you need your own web address

A company domain, or sign-in without a Claude account, needs a separate build: hosting (such as Vercel or Cloudflare), a sign-in service and a database (such as Supabase), and a new storage adapter in `src/lib/storage.ts`. The pages, calculations and charts can stay as they are.

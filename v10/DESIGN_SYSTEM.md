# Gallarzo LLC Rental Receipts — design system

_What the pages actually use. Update only when the look changes._

## Overview
Clean white Letter page: logo and title at the top, two rounded cards in the middle, a next month card, and contact details at the bottom.

## Color
| Token | Value | Where it appears |
|---|---|---|
| `--navy` | `#0e2a47` | Headings, icons, vacant banner |
| `--teal` | `#008374` | Second word of the title, main badge |
| `--light-teal` | `#eef7f6` | Amount Paid row |
| `--gray-bg` | `#f8f9fa` | Right card |
| `--border-color` | `#e0e0e0` | Card borders and lines |
| `--text-dark` | `#333333` | Body text |
| `--text-gray` | `#666666` | Labels and small text |
| `--red` | `#c82333` | Money owed |
| `--green` | `#28a745` | Paid, credit, zero balance |

## Typography
The styles ask for Montserrat, then Arial. Google's PDFs come out in **Arial**, so check layouts in Arial.

| Role | Size / weight |
|---|---|
| Title | 29px / 700 |
| Company name | 21px / 700 |
| Card headings | 14px / 700 |
| Rows | 13px / 500, amounts 600 |
| Small labels | 11px |
| Address blocks | 10pt |

## Layout
- Page 8.5 x 11 in, one page per receipt.
- Sender block at 0.52in from the top, 0.59in from the left. Recipient block at 2.18in from the top, 0.58in from the left. Keep both in place: receipts are mailed.
- Cards start 3.44in from the top, with 0.5in side margins. Left card 55%, right card 45%, 8px corners.

## Vacant page
Same page with the title PROPERTY VACANT, a navy banner in the Account Summary card, Vacancy Details on the right, and a Vacancy Summary card. It says it is an internal record, not a payment receipt.

## Approved constraints
- The receipt page is full from top to bottom. Put new details in the right card, which has room.
- The rent row's address is always two lines: street, then city.

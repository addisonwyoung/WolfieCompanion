# Wolfie Companion 

Wolfie Companion is not a single-purpose application, but an integrated student platform combining social networking, academic productivity, recommendation systems, scheduling, course communities, and campus utility features. 


## Problem Statement
Stony Brook students often rely on multiple disconnected platforms (Navigate360, CampusGroups, SBEngaged Website, GroupMe, etc.) to manage their academic and campus lives. Existing student communities are scattered across messaging apps, social media, and university-supported platforms, making it difficult for students to connect with classmates and manage their productivity. In addition, these platforms lack the connection piece in that they don’t have algorithms to recommend students who you may get along with. This fragmentation can also make it harder to stay organized, manage time effectively, collaborate with classmates, make informed course decisions, and find suitable study spaces. Our app aims to improve student productivity and connection by centralizing these everyday needs into one student-focused platform that provides scheduling and planning tools, course-based student communities, campus study space information, real-time crowd reporting, and verified anonymous course evaluations.

## Target Users
### Stony Brook Students
This application is specifically designed for students who want to improve their academic productivity, connect with classmates, and more easily navigate through campus resources. This application may be particularly useful for freshmen and transfer students who are transitioning into a new academic and social environment. Commuter students may also benefit from having an easier way to meet other classmates, discover study groups, and campus resources despite spending less time on campus. 

## Why is it a semester-long project?
* **Stony Brook student verification:** Users are required to log in using their Stony Brook email account and verify their email address before being granted access to the application. The application must securely authenticate users, maintain login sessions, and enforce the proper access permissions.
* **Automatic class retrieval from uploaded schedule:** Users can upload an image of their schedule and the application will automatically retrieve their classes, help them connect with other students enrolled in the same courses, and display reviews for those courses. This requires the use of computer vision and data extraction to accurately detect the courses the student is enrolled in. 
* **Student recommendations:** Users will be recommended to other students who share the same major, have similar interests, or are enrolled in the same courses. This requires us to design a ranking logic rather than displaying a simple list of users.
* **Multiple workflows that are interconnected:** Student dashboard, group chats, individual student messaging, course assignment reminders, course evals, schedules, and study spot finder all share user and course data. Changes within one portion of the application may need to impact several other features. 
* **Real-time functionality:**  Users can update their availability status and provide information about study spot availability, requiring real-time communication so that the application is able to update and retrieve data continuously and without delay. 
* **User-friendly interface:** Due to the many features the application provides, significant testing is needed to ensure that each workflow functions effectively and that the platform is organized, cohesive, and easy for users to navigate. 
* **Scalable and relational data management:**  The application must account for a large student user base and maintain relationships among users, courses, schedules, and connections. Therefore, we must be able to store many users, courses, and large amounts of shared data while maintaining reliable and efficient CRUD operations. 
* **Maintenance of dynamic data:** Ensuring that data is well-maintained and free of unnecessary duplicates or overlapping user data as more users interact with the application, given the large amount of user-generated data that must be stored and managed.
* **Safety and moderation:** Since users can message others and publish content, the platform requires blocking, reporting, permissions, and moderation tools that must be enforced throughout the application.
* **Ongoing user-driven development:** Even after the core features are implemented, the team will gather student feedback, identify additional challenges students face, and improve or expand the platform accordingly. Evaluating and integrating these ideas adds further design, development, and testing work throughout the semester.

## Scope
### Inside of Scope (V1)
* User accounts and profiles
* Schedule importing
* Group profiles & meeting recommendations
* Classmate discovery
* Direct messaging
* Study groups
* Study-location reports
* Anonymous course evaluations
### Outside of Scope
* "Who's Free Now" availability matching
* Roommate & housing matching
* Student marketplace
* Discussion forums
* Lost and found board
* Not a replacement for Solar course registration and Brightspace
  
**These features may be added in future versions but are not part of the core functionality of the application.** 

## Requirements
### 1. Schedule upload & classmate discovery
**What:** Students must be able to upload or enter their class schedule and identify other users who share the same classes.  
**How:** The system should accurately extract course information to allow students to confirm or correct detected classes. This should only display profile information the student wishes to share.
### 2. Student communication
**What:** Students must be able to message classmates and create group chats for course-related or social communication.  
**How:** Messages should persist across sessions, update reliably, and only be visible to the intended participants. 
### 3. Student recommendations
**What:** The application must recommend potential friends, study partners, or classmates based on shared characteristics such as courses, majors, interests, and academic goals.  
**How:** Recommendations should be ranked using relevant profile and schedule information and should allow users to choose what information is considered.
### 4. Study group formation & scheduling
**What:** Students must be able to find classmates with compatible courses to form study groups, and compare group members’ schedules to find possible meeting availability.  
**How:** The app should calculate overlapping availability between students who have different schedules and clearly display suitable time windows for the group.
### 5. Study space discovery & crowd reporting
**What:** Students must be able to browse campus study spaces and view student-reported crowd levels.  
**How:** Crowd reports should include timestamps, recent reports should be prioritized, and users should be able to filter study spaces by characterization: location, noise level, and amenities. 
### 6. Productivity & assignment management
**What:** Students must be able to track upcoming assignments and receive reminders of important deadlines for exams, projects, and homeworks.  
**How:** Deadlines should remain saved across sessions and reminders should be presented early enough to be helpful.
### 7. Anonymous course evaluations
**What:** Verified Stony Brook students must be able to view previous course evaluations and anonymously submit feedback for courses they have taken.  
**How:** Evaluations should include structured information such as workload, difficulty, and overall experience, while the identity of the student will be hidden. 
### 8. Student account verification & privacy
**What:** Users must be able to create accounts and verify that they are affiliated with Stony Brook University.  
**How:** Verification and authentication credentials must be stored securely and student-only functionality must be restricted to these verified accounts.

## User Stories
**Social Features: "As a Stony Brook student..."**
* I want to upload an image of my schedule and find classmates to connect with in my courses.
* I want to message classmates and create group chats so that we can get to know one another.
* I want to receive friendship recommendations based on shared classes, majors, and interests.
* I want to find classmates with similar availability and academic goals so that I can form effective study groups.
* I want to see people's status (busy, available) so that I can see who is currently available to study or hang out.

**Utility Features: "As a Stony Brook student..."**
* I want my uploaded schedule to be automatically converted into a course list so that I do not have to enter every class manually.
* I want to view student-reported crowd levels at campus study locations so that I can quickly find an appropriate place to work.
* I want the application to compare group members’ schedules so that we can find a convenient meeting time.
* I want to get reminders of upcoming assignment deadlines so that I can manage my time efficiently.
* I want to view past course evaluations so that I can have a better understanding of what to expect from a specific course. 
* I want to anonymously submit my reasonable feedback on a course without fear of repercussions.

## Roles
* **AY- Frontend/UI:** Responsible for the React/TypeScript user interface, navigation, dashboard, responsive design, and integrating frontend components with backend APIs
* **MJ- Backend & Database:** Responsible for the Node.js/Express backend, PostgreSQL/Prisma database schema, API endpoints, and core application logic
* **KE- Social & Real-Time Features:** Responsible for message, group chats, user status, classmate connections, availability comparison, and Socket.IO integration
* **HC- Campus Service & Intelligent Features:** Responsible for study space/crowd reporting, course evaluations, student recommendations, schedule-image extraction, and integrations with external APIs

**All developers will contribute to testing, debugging, code reviews, documentation, and integration across the whole application.**

**Branches & Pull Requests:** Developers work on individual feature branches to avoid disrupting the stable main branch. Completed features must be submitted through pull requests for the team to review and test before being merged into main.

## Rough Architecture Sketch
### Frontend: React + TypeScript
* React builds the pages/components:
    * Login
    * Dashboard
    * Classmate recommendations
    * Messages
    * Study spaces
    * Course reviews
* TypeScript is JS with type checking which helps catch mistakes earlier
### Backend: Node.js + Express + TypeScript
* Node.js lets us run JS and TypeScript on the server
* Express is a good framework for creating API routes easily
### Database: PostgreSQL
* Database that will store our permanent app data, PostgreSQL is relational which fits our app perfectly because our data has many relationships
  * Users, courses, schedules, friendships, messages, assignments, course evaluations, study spaces, crowd reports
### ORM (object-relational mapping): Prisma
* Prisma will sit between our backend and PostgreSQL
* With Prisma we can write more TypeScript friendly queries rather than raw SQL
### Auth: Firebase Auth for student verification
* Use this to verify through their SBU email address before granting access 
### Real-Time messaging/status: Socket.IO
* Socket.IO keeps a live connection between the frontend and backend so messaging doesn’t have to constantly refresh to get live state 
### File/image uploads: Firebase Storage
* Store profile pictures, schedule screenshots
### Resend/SendGrid: Email reminders 
* Firebase Auth’s templates are designed for login and verification, so reminder emails are sent through Resend/SendGrid instead.
### Maps/Location: Mapbox
* Power the campus map/study-space portion 
* Click location → crowd level, noise, amenities, etc
* Maintain our own studyspace records in PostgreSQL and use mapbox to visualize them
### AI/Vision service
* Vision API for schedule extraction
* Must be checked with our database 

const express = require('express')
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const path = require('path')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')

const app = express()
app.use(express.json())

let db
const DBPath = path.join(__dirname, 'twitterClone.db')

const initDB = async () => {
  try {
    db = await open({
      filename: DBPath,
      driver: sqlite3.Database,
    })

    app.listen(3000, () => {
      console.log('The server has started and running at PORT:3000')
    })
  } catch (e) {
    console.log(e.message)
    process.exit(1)
  }
}

initDB()

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization

  if (authHeader === undefined) {
    res.status(401).send('Invalid JWT Token')
  } else {
    const jwtToken = authHeader.split(' ')[1]

    jwt.verify(jwtToken, 'SECRET', (error, payload) => {
      if (error) {
        res.status(401).send('Invalid JWT Token')
      } else {
        req.username = payload.username
        next()
      }
    })
  }
}

// TEST API
app.get('/', authenticate, async (req, res) => {
  const qry = `
  SELECT user_id FROM user WHERE username='narendramodi'
  `
  let results = await db.get(qry)
  res.status(200).send(results)
})

// API 1

app.post('/register/', async (req, res) => {
  const {username, password, name, gender} = req.body

  const chechUserQry = `
  SELECT * FROM user WHERE username='${username}'
  `
  const check = await db.get(chechUserQry)

  if (check) {
    res.status(400).send('User already exists')
  } else {
    if (password.length < 6) {
      res.status(400).send('Password is too short')
    } else {
      const hashedPassword = await bcrypt.hash(password, 8)
      const qry = `
        INSERT INTO user 
        (username,password,name,gender)
        VALUES 
        ('${username}','${hashedPassword}','${name}','${gender}')
        `
      await db.run(qry)
      res.status(200).send('User created successfully')
    }
  }
})

// API 2
app.post('/login/', async (req, res) => {
  const {username, password} = req.body

  const chechUserQry = `
    SELECT * FROM user WHERE username='${username}'
    `
  const check = await db.get(chechUserQry)

  if (!check) {
    res.status(400).send('Invalid user')
  } else {
    const match = await bcrypt.compare(password, check.password)
    if (!match) {
      res.status(400).send('Invalid password')
    } else {
      const payload = {
        username: check.username,
      }

      const jwtToken = jwt.sign(payload, 'SECRET')

      res.send({
        jwtToken,
      })
    }
  }
})

// API 3
app.get('/user/tweets/feed/', authenticate, async (req, res) => {
  const userName = req.username
  console.log(userName)
  let getUserId = `
    SELECT user_id FROM user WHERE username='${userName}'
    `
  const userId = await db.get(getUserId)
  const getTweets = `
  SELECT u.username,tw.tweet,tw.date_time AS dateTime
  FROM user u INNER JOIN tweet tw ON tw.user_id=u.user_id
  WHERE tw.user_id IN (
    SELECT following_user_id FROM follower
    WHERE follower_user_id=${userId.user_id}
  ) ORDER BY tw.date_time DESC LIMIT 4

  `
  let theTweets = await db.all(getTweets)

  res.status(200).send(theTweets)
})

// API 4

app.get('/user/following/', authenticate, async (req, res) => {
  const userName = req.username
  console.log(userName)
  let getUserId = `
        SELECT user_id FROM user WHERE username='${userName}'
        `
  const userId = await db.get(getUserId)
  const getUser = `
SELECT u.name
FROM user u
INNER JOIN follower f
ON u.user_id = f.following_user_id
WHERE f.follower_user_id = ${userId.user_id};
`
  let names = await db.all(getUser)

  res.status(200).send(names)
})

// API 5

app.get('/user/followers/', authenticate, async (req, res) => {
  const userName = req.username
  console.log(userName)
  let getUserId = `
        SELECT user_id FROM user WHERE username='${userName}'
        `
  const userId = await db.get(getUserId)
  const getUser = `
SELECT u.name
FROM user u
INNER JOIN follower f
ON u.user_id = f.follower_user_id
WHERE f.following_user_id = ${userId.user_id};
`
  let names = await db.all(getUser)

  res.status(200).send(names)
})

// API 6

app.get('/tweets/:tweetId/', authenticate, async (req, res) => {
  const {tweetId} = req.params
  const userName = req.username

  const currentUser = await db.get(
    `SELECT user_id FROM user WHERE username='${userName}'`,
  )
  const tweetOwner = await db.get(
    `SELECT user_id,tweet,date_time FROM tweet WHERE tweet_id=${tweetId}`,
  )
  const checkFollow = await db.get(
    `SELECT * from follower WHERE follower_user_id=${currentUser.user_id} AND following_user_id=${tweetOwner.user_id}`,
  )
  if (!checkFollow) {
    res.status(401).send('Invalid Request')
  } else {
    const likes = await db.get(
      `SELECT COUNT(*) AS likes FROM like WHERE tweet_id=${tweetId}`,
    )

    const replies = await db.get(
      `SELECT COUNT(*) AS replies FROM reply WHERE tweet_id=${tweetId}`,
    )

    res.status(200).send({
      tweet: tweetOwner.tweet,
      likes: likes.likes,
      replies: replies.replies,
      dateTime: tweetOwner.date_time,
    })
  }
})

// API 7

app.get('/tweets/:tweetId/likes/', authenticate, async (req, res) => {
  const {tweetId} = req.params
  const username = req.username

  const currentUser = await db.get(
    `SELECT user_id FROM user WHERE username='${username}'`,
  )
  const tweetOwner = await db.get(
    `SELECT user_id,tweet,date_time FROM tweet WHERE tweet_id=${tweetId}`,
  )
  const checkFollow = await db.get(
    `SELECT * from follower WHERE follower_user_id=${currentUser.user_id} AND following_user_id=${tweetOwner.user_id}`,
  )
  if (!checkFollow) {
    res.status(401).send('Invalid Request')
  } else {
    const likes = await db.all(
      `SELECT u.username FROM user u INNER JOIN like l
      ON u.user_id=l.user_id WHERE tweet_id=${tweetId}`,
    )

    const list = []
    for (like of likes) {
      list.push(like.username)
    }

    res.status(200).send({
      likes: list,
    })
  }
})

// API 8

app.get('/tweets/:tweetId/replies/', authenticate, async (req, res) => {
  const {tweetId} = req.params
  const username = req.username

  const currentUser = await db.get(
    `SELECT user_id FROM user WHERE username='${username}'`,
  )
  const tweetOwner = await db.get(
    `SELECT user_id,tweet,date_time FROM tweet WHERE tweet_id=${tweetId}`,
  )
  const checkFollow = await db.get(
    `SELECT * from follower WHERE follower_user_id=${currentUser.user_id} AND following_user_id=${tweetOwner.user_id}`,
  )
  if (!checkFollow) {
    res.status(401).send('Invalid Request')
  } else {
    const replies = await db.all(
      `SELECT u.name,r.reply FROM user u INNER JOIN reply r
      ON u.user_id=r.user_id WHERE r.tweet_id=${tweetId}`,
    )
    res.status(200).send({
      replies: replies,
    })
  }
})

// API 9
app.get('/user/tweets/', authenticate, async (req, res) => {
  const username = req.username

  const currentUser = await db.get(
    `SELECT user_id FROM user WHERE username='${username}'`,
  )

  const tweet = await db.all(`
SELECT
  t.tweet,
  COUNT(DISTINCT l.like_id) AS likes,
  COUNT(DISTINCT r.reply_id) AS replies,
  t.date_time AS dateTime
FROM tweet t
LEFT JOIN like l
ON t.tweet_id = l.tweet_id
LEFT JOIN reply r
ON t.tweet_id = r.tweet_id
WHERE t.user_id = ${currentUser.user_id}
GROUP BY t.tweet_id
ORDER BY t.date_time DESC;
`)
  res.status(200).send(tweet)
})

// API 10

app.post('/user/tweets/', authenticate, async (req, res) => {
  const {tweet} = req.body
  const username = req.username

  const currentUser = await db.get(
    `SELECT user_id FROM user WHERE username='${username}'`,
  )
  await db.run(`INSERT INTO tweet (tweet,user_id) VALUES
  ('${tweet}',${currentUser.user_id}) `)

  res.send('Created a Tweet')
})

// API 11

app.delete('/tweets/:tweetId/', authenticate, async (req, res) => {
  const {tweetId} = req.params
  const username = req.username

  const currentUser = await db.get(
    `SELECT user_id FROM user WHERE username='${username}'`,
  )
  const tweetOwner = await db.get(
    `SELECT user_id,tweet,date_time FROM tweet WHERE tweet_id=${tweetId}`,
  )
  if (currentUser.user_id === tweetOwner.user_id) {
    await db.run(`DELETE FROM tweet WHERE tweet_id=${tweetId}`)
    res.status(200).send('Tweet Removed')
  } else {
    res.status(401).send('Invalid Request')
  }
})

module.exports = app

const express = require('express');
const app = express();
const mysql = require('mysql2');
const path = require('path');
const cors = require('cors');
const multer = require('multer');
app.use(express.static('public'));

app.set('view engine','ejs');
app.set('views',path.join(__dirname,'views'));

app.use(cors());
app.use(express.urlencoded({extended:false}));
app.use('/uploads',express.static(path.join(__dirname,'uploads')));

// DB
const db = mysql.createConnection({
    host:'localhost',
    user:'root',
    password:'root',
    database:'ecommerce_db'
});

db.connect(err=>{
    if(err) throw err;
    console.log("Database Connected");
});

// Multer
const storage = multer.diskStorage({
    destination:(req,file,cb)=>{
        cb(null,path.join(__dirname,'uploads'));
    },
    filename:(req,file,cb)=>{
        cb(null,Date.now()+path.extname(file.originalname));
    }
});
const upload = multer({storage:storage});


// PROFILE PAGE
app.get('/',(req,res)=>{
    res.render('select-profile');
});
app.get('/login',(req,res)=>{
    res.render('user/user-login');
});

// LOGIN
app.get('/user-login',(req,res)=>{
    res.render('user/user-login');
});

app.get('/admin-login',(req,res)=>{
    res.render('admin/admin-login');
});

app.post('/login',(req,res)=>{
    let {username,password,role} = req.body;

    let query=`
    SELECT * FROM users
    WHERE username=? AND password=? AND role=?
    `;

    db.query(query,[username,password,role],(err,result)=>{
        if(result.length>0){
            if(role=='admin'){
                res.redirect('/admin/products');
            }else{
                res.redirect('/user');
            }
        }else{
            res.send("Invalid Login");
        }
    });
});


// USER HOME
app.get('/user',(req,res)=>{
    let search = req.query.search || '';

    let query=`
    SELECT * FROM products
    WHERE product_name LIKE ?
    ORDER BY created_at DESC
    `;

    db.query(query,[`${search}%`],(err,result)=>{
        if(err) throw err;
        result.forEach(p=>{
            p.images=p.images?p.images.split(','):[];
        });
        res.render('user/index',{product:result});
    });
});


// LIVE SEARCH
app.get('/live-search',(req,res)=>{
    let search=req.query.search||'';

    let query=`
    SELECT * FROM products
    WHERE product_name LIKE ?
    `;

    db.query(query,[`${search}%`],(err,result)=>{
        result.forEach(p=>{
            p.images=p.images?p.images.split(','):[];
        });
        res.json(result);
    });
});


// PRODUCT DETAIL
app.get('/product/:id',(req,res)=>{
    let query=`SELECT * FROM products WHERE product_id=?`;

    db.query(query,[req.params.id],(err,result)=>{
        let product=result[0];
        product.images=product.images?product.images.split(','):[];
        res.render('user/product-detail',{product});
    });
});


// ADD TO CART
app.get('/add-to-cart/:id',(req,res)=>{
    let pid=req.params.id;

    let check=`SELECT * FROM cart WHERE product_id=?`;

    db.query(check,[pid],(err,result)=>{
        if(result.length>0){
            let update=`UPDATE cart SET quantity=quantity+1 WHERE product_id=?`;
            db.query(update,[pid],()=>res.redirect('/cart'));
        }else{
            let insert=`INSERT INTO cart(product_id,quantity) VALUES(?,1)`;
            db.query(insert,[pid],()=>res.redirect('/cart'));
        }
    });
});


// CART PAGE
app.get('/cart',(req,res)=>{
    let query=`
    SELECT 
    cart.product_id,
    cart.quantity,
    products.product_name,
    products.price,
    products.images
    FROM cart
    JOIN products
    ON cart.product_id=products.product_id
    `;

    db.query(query,(err,result)=>{
        result.forEach(p=>{
            p.images=p.images?p.images.split(','):[];
        });
        res.render('user/cart',{cart:result});
    });
});


// ➕ INCREASE
app.get('/increase-cart/:id',(req,res)=>{
    let pid=req.params.id;

    let query=`
    UPDATE cart
    SET quantity=quantity+1
    WHERE product_id=?
    `;

    db.query(query,[pid],()=>res.redirect('/cart'));
});


// ➖ DECREASE
app.get('/decrease-cart/:id',(req,res)=>{
    let pid=req.params.id;

    let update=`
    UPDATE cart
    SET quantity=quantity-1
    WHERE product_id=?
    `;

    db.query(update,[pid],()=>{
        let del=`
        DELETE FROM cart
        WHERE product_id=? AND quantity<=0
        `;
        db.query(del,[pid],()=>res.redirect('/cart'));
    });
});


// CHECKOUT
app.get('/checkout',(req,res)=>{
    let query=`
    SELECT cart.quantity,products.*
    FROM cart
    JOIN products
    ON cart.product_id=products.product_id
    `;

    db.query(query,(err,result)=>{
        let total=0;
        result.forEach(item=>{
            total+=item.price*item.quantity;
        });

        res.render('user/checkout',{
            cart:result,
            total:total
        });
    });
});


// PLACE ORDER
app.get('/place-order',(req,res)=>{
    let query=`
    SELECT cart.quantity,products.*
    FROM cart
    JOIN products
    ON cart.product_id=products.product_id
    `;

    db.query(query,(err,result)=>{

        result.forEach(item=>{
            let total=item.price*item.quantity;

            let insert=`
            INSERT INTO orders(product_id,quantity,total_price)
            VALUES(?,?,?)
            `;

            db.query(insert,[
                item.product_id,
                item.quantity,
                total
            ]);
        });

        db.query("DELETE FROM cart");
        res.send("Order Placed Successfully");
    });
});


// ADMIN PANEL
app.get('/admin/products',(req,res)=>{
    db.query("SELECT * FROM products",(err,result)=>{
      res.render('admin/products',{data:result});
    });
});


// ADD PRODUCT PAGE
app.get('/admin/add-product',(req,res)=>{
    res.render('admin/add-product');
});


// SAVE PRODUCT
app.post('/admin/save-product',upload.array('productImage',3),(req,res)=>{
    const images=req.files.map(f=>f.filename).join(',');

    let query=`
    INSERT INTO products
    (product_name,description,price,stock,category,images)
    VALUES(?,?,?,?,?,?)
    `;

    db.query(query,[
        req.body.name,
        req.body.description,
        req.body.price,
        req.body.stock,
        req.body.category,
        images
    ],()=>res.redirect('/admin/products'));
});
// DELETE PRODUCT
app.get('/admin/delete-product/:id', (req, res) => {
    let productId = req.params.id;

    // First get images to delete from uploads folder
    db.query("SELECT images FROM products WHERE product_id = ?", [productId], (err, result) => {
        if (result.length > 0) {
            let images = result[0].images;

            if (images) {
                images.split(',').forEach(img => {
                    const fs = require('fs');
                    const imgPath = path.join(__dirname, 'uploads', img);

                    if (fs.existsSync(imgPath)) {
                        fs.unlinkSync(imgPath);
                    }
                });
            }
        }

        // Delete product from DB
        db.query("DELETE FROM products WHERE product_id = ?", [productId], () => {
            res.redirect('/admin/products');
        });
    });
});

app.listen(8000,()=>{
    console.log("Server running on 8000");
});